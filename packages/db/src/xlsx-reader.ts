import { readFile } from "node:fs/promises";
import { inflateRawSync } from "node:zlib";

export interface SimpleWorksheet {
  name: string;
  rows: string[][];
}

/**
 * Minimal dependency-free OOXML (.xlsx) reader.
 * Reads workbook metadata, sharedStrings, and worksheet cell values while
 * safely ignoring drawings/charts that crash ExcelJS on workbooks with charts.
 */
export async function readXlsxSheets(filePath: string): Promise<SimpleWorksheet[]> {
  const buf = await readFile(filePath);
  const files = readZipEntries(buf);

  const sharedStringsXml = files.get("xl/sharedStrings.xml")?.toString("utf8");
  const sharedStrings = sharedStringsXml ? parseSharedStrings(sharedStringsXml) : [];

  const workbookXml = files.get("xl/workbook.xml")?.toString("utf8");
  const relsXml = files.get("xl/_rels/workbook.xml.rels")?.toString("utf8");
  if (!workbookXml || !relsXml) {
    throw new Error("Invalid .xlsx archive: missing workbook.xml or workbook.xml.rels");
  }

  const relTargets = new Map<string, string>();
  for (const match of relsXml.matchAll(/<Relationship\b[^>]*>/g)) {
    const tag = match[0];
    const id = getXmlAttr(tag, "Id");
    const target = getXmlAttr(tag, "Target");
    if (id && target) {
      const normalized = target.replace(/^\/+/, "");
      relTargets.set(id, normalized.startsWith("xl/") ? normalized : `xl/${normalized}`);
    }
  }

  const sheets: SimpleWorksheet[] = [];
  for (const match of workbookXml.matchAll(/<sheet\b[^>]*>/g)) {
    const tag = match[0];
    const name = decodeXmlEntities(getXmlAttr(tag, "name") ?? "");
    const rId = getXmlAttr(tag, "r:id");
    if (!name || !rId) continue;
    const target = relTargets.get(rId);
    if (!target) continue;
    const sheetXml = files.get(target)?.toString("utf8");
    if (!sheetXml) continue;
    sheets.push({
      name,
      rows: parseWorksheetRows(sheetXml, sharedStrings),
    });
  }

  return sheets;
}

function readZipEntries(buf: Buffer): Map<string, Buffer> {
  // Locate End of Central Directory (EOCD) signature 0x06054b50
  const maxCommentLen = 0xffff;
  const searchStart = Math.max(0, buf.length - 22 - maxCommentLen);
  let eocdOffset = -1;
  for (let i = buf.length - 22; i >= searchStart; i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset === -1) {
    throw new Error("Invalid zip archive: EOCD record not found");
  }

  const totalEntries = buf.readUInt16LE(eocdOffset + 10);
  const cdOffset = buf.readUInt32LE(eocdOffset + 16);
  const entries = new Map<string, Buffer>();

  let offset = cdOffset;
  for (let i = 0; i < totalEntries; i++) {
    if (buf.readUInt32LE(offset) !== 0x02014b50) break;
    const method = buf.readUInt16LE(offset + 10);
    const compressedSize = buf.readUInt32LE(offset + 20);
    const nameLen = buf.readUInt16LE(offset + 28);
    const extraLen = buf.readUInt16LE(offset + 30);
    const commentLen = buf.readUInt16LE(offset + 32);
    const localHeaderOffset = buf.readUInt32LE(offset + 42);
    const entryName = buf.subarray(offset + 46, offset + 46 + nameLen).toString("utf8");

    offset += 46 + nameLen + extraLen + commentLen;

    // Only inflate XML entries we actually need
    if (
      entryName === "xl/sharedStrings.xml" ||
      entryName === "xl/workbook.xml" ||
      entryName === "xl/_rels/workbook.xml.rels" ||
      entryName.startsWith("xl/worksheets/sheet")
    ) {
      const localNameLen = buf.readUInt16LE(localHeaderOffset + 26);
      const localExtraLen = buf.readUInt16LE(localHeaderOffset + 28);
      const dataStart = localHeaderOffset + 30 + localNameLen + localExtraLen;
      const rawData = buf.subarray(dataStart, dataStart + compressedSize);
      if (method === 0) {
        entries.set(entryName, rawData);
      } else if (method === 8) {
        entries.set(entryName, inflateRawSync(rawData));
      }
    }
  }

  return entries;
}

function getXmlAttr(tag: string, name: string): string | undefined {
  const re = new RegExp(`\\b${name}="([^"]*)"`);
  return tag.match(re)?.[1];
}

function decodeXmlEntities(str: string): string {
  return str
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex: string) => String.fromCodePoint(Number.parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec: string) => String.fromCodePoint(Number.parseInt(dec, 10)))
    .replace(/&amp;/g, "&");
}

function extractTextRuns(xml: string): string {
  let out = "";
  for (const match of xml.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)) {
    out += decodeXmlEntities(match[1] ?? "");
  }
  return out;
}

function parseSharedStrings(xml: string): string[] {
  const strings: string[] = [];
  for (const match of xml.matchAll(/<si\b[^>]*>([\s\S]*?)<\/si>/g)) {
    strings.push(extractTextRuns(match[1] ?? ""));
  }
  return strings;
}

function columnRefToIndex(ref: string): number {
  let idx = 0;
  for (const ch of ref) {
    const code = ch.charCodeAt(0);
    if (code >= 65 && code <= 90) {
      idx = idx * 26 + (code - 64);
    } else if (code >= 97 && code <= 122) {
      idx = idx * 26 + (code - 96);
    } else {
      break;
    }
  }
  return idx - 1;
}

function parseWorksheetRows(xml: string, sharedStrings: string[]): string[][] {
  const rows: string[][] = [];

  for (const rowMatch of xml.matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)) {
    const rowBody = rowMatch[1] ?? "";
    const rowValues: string[] = [];

    for (const cellMatch of rowBody.matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const attrs = cellMatch[1] ?? "";
      const body = cellMatch[2] ?? "";
      const ref = getXmlAttr(attrs, "r");
      if (!ref) continue;
      const colIdx = columnRefToIndex(ref);
      const cellType = getXmlAttr(attrs, "t");

      let value = "";
      if (cellType === "s") {
        const v = body.match(/<v[^>]*>([\s\S]*?)<\/v>/)?.[1];
        const sIdx = v !== undefined ? Number.parseInt(v.trim(), 10) : -1;
        value = sharedStrings[sIdx] ?? "";
      } else if (cellType === "inlineStr") {
        value = extractTextRuns(body);
      } else if (cellType === "str") {
        const v = body.match(/<v[^>]*>([\s\S]*?)<\/v>/)?.[1];
        value = v !== undefined ? decodeXmlEntities(v) : "";
      } else {
        const v = body.match(/<v[^>]*>([\s\S]*?)<\/v>/)?.[1];
        value = v !== undefined ? decodeXmlEntities(v.trim()) : "";
      }

      rowValues[colIdx] = value;
    }

    rows.push(rowValues);
  }

  return rows;
}
