import "./env";
import { existsSync } from "node:fs";
import { basename, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { and, eq, inArray, sql } from "drizzle-orm";
import {
  buildNameSearchFields,
  cleanText,
  extractWorkCity,
  normalizeSubCaste,
  parseCategory,
  parseDobAndYear,
  parseEducationLevel,
  parseHasDisability,
  parseHeightToInches,
  parseIncomeToAnnualInr,
  parseMaritalStatus,
  parsePhoneNumbers,
  parseSrNo,
  type ParsedCategory,
} from "@soyarik/domain";
import { createDbClient } from "./client";
import { candidatePhones, candidateProfiles, catalogEntries, catalogs } from "./schema";
import { readXlsxSheets } from "./xlsx-reader";

const __dirname = dirname(fileURLToPath(import.meta.url));
const DEFAULT_SEED_FILE = resolve(
  __dirname,
  "../../../data/matrimony_candidates_complete_v3.xlsx"
);

type FieldKey =
  | "srNo"
  | "pageNo"
  | "category"
  | "name"
  | "dob"
  | "birthYear"
  | "height"
  | "brothers"
  | "sisters"
  | "education"
  | "occupation"
  | "income"
  | "fatherName"
  | "motherName"
  | "address"
  | "mobileNumbers"
  | "fatherOccupation"
  | "farmLand"
  | "maternalFamily"
  | "maternalContact"
  | "expectations"
  | "subCaste"
  | "remarks"
  | "duplicateFlag";

const HEADER_ALIASES: Record<FieldKey, string[]> = {
  srNo: ["sr_no", "srno", "sr no", "sr.", "अ.क्र.", "अ.क्र", "serial", "serial no"],
  pageNo: ["pdf page", "page_no", "page no", "page", "पृष्ठ क्र.", "पृष्ठ क्र", "पृष्ठ"],
  category: ["category", "gender", "type", "प्रकार", "गट", "युवती/युवक", "वर्ग"],
  name: [
    "name",
    "full_name",
    "candidate_name",
    "युवतीचे नांव",
    "युवकाचे नांव",
    "नांव",
    "नाव",
    "संपूर्ण नांव",
    "संपूर्ण नाव",
  ],
  dob: ["dob", "date_of_birth", "birth_date", "जन्म दिनांक", "जन्मतारीख", "जन्म तारीख"],
  birthYear: ["birth_year", "year_of_birth", "birth year", "जन्म वर्ष", "जन्मवर्ष"],
  height: ["height", "उंची"],
  brothers: ["brothers", "brother", "भाऊ"],
  sisters: ["sisters", "sister", "बहिण", "बहीण"],
  education: ["education", "qualification", "शिक्षण"],
  occupation: ["occupation", "profession", "job", "व्यवसाय / नोकरी", "व्यवसाय", "नोकरी"],
  income: ["income", "salary", "annual_income", "उत्पन्न", "वार्षिक उत्पन्न", "पगार"],
  fatherName: ["father_name", "father name", "वडीलांचे नांव", "वडिलांचे नाव", "वडिलांचे नांव"],
  motherName: ["mother_name", "mother name", "आईचे नांव", "आईचे नाव"],
  address: ["address", "पत्ता", "राहणार", "गावाचे नाव"],
  mobileNumbers: [
    "mobile_numbers",
    "mobile",
    "phone",
    "contact",
    "mobile_no",
    "मोबाईल क्र.",
    "मोबाईल क्र",
    "मोबाईल",
    "संपर्क",
    "फोन",
  ],
  fatherOccupation: [
    "father_occupation",
    "father occupation",
    "वडीलांचा व्यवसाय",
    "वडिलांचा व्यवसाय",
  ],
  farmLand: ["farm_land", "farm", "land", "agriculture", "शेती", "जमीन"],
  maternalFamily: ["maternal_family", "mamkul", "maternal", "मामकुळ", "मामाकुळ", "मामा"],
  maternalContact: [
    "maternal_contact",
    "mamkul_mobile",
    "maternal_mobile",
    "मामकुळ मोबाईल",
    "मामाकुळ मोबाईल",
    "मामकुळ संपर्क",
  ],
  expectations: ["expectations", "expectation", "partner_expectations", "अपेक्षा"],
  subCaste: ["sub_caste", "subcaste", "branch", "shakha", "शाखा", "पोटजात"],
  remarks: ["remarks", "note", "notes", "special_note", "विशेष नोंद", "नोंद", "टीप"],
  duplicateFlag: [
    "duplicate status",
    "डुप्लिकेट तपासणी",
    "is_duplicate",
    "duplicate",
    "dup_flag",
    "duplicate_flag",
    "status",
  ],
};

function normalizeHeader(h: string): string {
  return h
    .replace(/\u00a0/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

const FIELD_MATCH_PRIORITY: FieldKey[] = [
  "fatherOccupation",
  "fatherName",
  "motherName",
  "maternalContact",
  "maternalFamily",
  "duplicateFlag",
  "birthYear",
  "dob",
  "pageNo",
  "srNo",
  "category",
  "name",
  "height",
  "brothers",
  "sisters",
  "education",
  "occupation",
  "income",
  "address",
  "mobileNumbers",
  "farmLand",
  "expectations",
  "subCaste",
  "remarks",
];

function matchHeaderToField(rawHeader: string): FieldKey | null {
  const cleaned = cleanText(rawHeader);
  if (!cleaned) return null;
  const norm = normalizeHeader(cleaned);

  // Split multiline Excel headers (e.g., "मोबाईल क्र.\n(Mobile)") BEFORE normalizing
  const parts = rawHeader
    .split(/\r?\n/)
    .map((p) => normalizeHeader(p.replace(/[()]/g, "")))
    .filter(Boolean);

  for (const key of FIELD_MATCH_PRIORITY) {
    const aliases = HEADER_ALIASES[key];
    if (
      aliases.some((alias) => {
        const a = normalizeHeader(alias);
        return norm === a || parts.includes(a);
      })
    ) {
      return key;
    }
  }

  // Safe substring fallback for decorated headers (only longer, unambiguous aliases)
  for (const key of FIELD_MATCH_PRIORITY) {
    const aliases = HEADER_ALIASES[key];
    if (
      aliases.some((alias) => {
        const a = normalizeHeader(alias);
        return a.length >= 4 && !a.startsWith("क्र") && norm.includes(a);
      })
    ) {
      return key;
    }
  }
  return null;
}

function inferCategoryFromSheetName(sheetName: string): ParsedCategory | null {
  return parseCategory(sheetName);
}

/**
 * Crucial: the workbook marks original rows as "Original (Duplicated at Sr. 301)"
 * and actual extra duplicates as "Duplicate of Sr. 30 (Page 3)".
 * Only skip true duplicate rows, NEVER the originals!
 */
function isTruthyDuplicateFlag(raw: unknown): boolean {
  const str = cleanText(raw)?.toLowerCase();
  if (!str) return false;
  if (str.startsWith("original") || str === "unique") return false;
  return (
    str.startsWith("duplicate of") ||
    str === "duplicate" ||
    str === "true" ||
    str === "yes" ||
    str === "1" ||
    str.includes("duplicate of") ||
    str.includes("डुप्लिकेट")
  );
}

function getArgValue(args: string[], prefix: string): string | undefined {
  return args.find((a) => a.startsWith(prefix))?.slice(prefix.length);
}

function parseCliArgs() {
  const args = process.argv.slice(2);
  const dryRun = args.includes("--dry-run");
  const fileArg = getArgValue(args, "--file=");
  const filePath = fileArg
    ? resolve(process.cwd(), fileArg)
    : process.env.SEED_FILE
      ? resolve(process.cwd(), process.env.SEED_FILE)
      : DEFAULT_SEED_FILE;

  const catalog = {
    slug: getArgValue(args, "--catalog-slug=") ?? "amravati-26-27",
    name: getArgValue(args, "--catalog-name=") ?? "Amravati",
    nameMr: getArgValue(args, "--catalog-name-mr=") ?? "अमरावती",
    city: getArgValue(args, "--catalog-city=") ?? "Amravati",
    year: getArgValue(args, "--catalog-year=") ?? "26-27",
    sourceFile: basename(filePath),
  };

  return { dryRun, filePath, catalog };
}

interface ParsedRecord {
  sheetName: string;
  rowNumber: number;
  srNo: number | null;
  pageNo: number | null;
  category: ParsedCategory;
  nameMr: string;
  nameEn: string;
  namePhonetic: string;
  dob: string | null;
  dobRaw: string | null;
  birthYear: number | null;
  heightInches: number | null;
  heightRaw: string | null;
  maritalStatus: "never_married" | "remarriage" | "divorced" | "widowed" | "other";
  hasDisability: boolean;
  subCaste: string | null;
  subCasteNormalized: string | null;
  brothersRaw: string | null;
  sistersRaw: string | null;
  educationRaw: string | null;
  educationLevel: number | null;
  occupationRaw: string | null;
  workCity: string | null;
  incomeRaw: string | null;
  incomeAnnualInr: number | null;
  fatherName: string | null;
  fatherNameEn: string | null;
  fatherNamePhonetic: string | null;
  motherName: string | null;
  motherNameEn: string | null;
  motherNamePhonetic: string | null;
  fatherOccupation: string | null;
  farmLand: string | null;
  address: string | null;
  maternalFamily: string | null;
  maternalFamilyEn: string | null;
  maternalFamilyPhonetic: string | null;
  expectationsRaw: string | null;
  remarksRaw: string | null;
  phones: Array<{ phone: string; phoneRaw: string; label: "candidate" | "maternal"; isPrimary: boolean }>;
  rawImportData: Record<string, unknown>;
}

function buildOptionalSearchFields(raw: string | null) {
  if (!raw) return { en: null, phonetic: null };
  const fields = buildNameSearchFields(raw);
  return { en: fields.nameEn, phonetic: fields.namePhonetic };
}

async function main() {
  const { dryRun, filePath, catalog } = parseCliArgs();

  if (!existsSync(filePath)) {
    console.error(`Seed Excel file not found: ${filePath}`);
    console.error(
      "Place matrimony_candidates_complete_v3.xlsx in ./data/ or pass --file=/path/to/file.xlsx"
    );
    process.exit(1);
  }

  console.log(
    `Reading workbook: ${filePath} -> catalog "${catalog.name}" (${catalog.year}, slug=${catalog.slug})${dryRun ? " (DRY RUN)" : ""}`
  );
  const worksheets = await readXlsxSheets(filePath);

  const records: ParsedRecord[] = [];
  const seenKeys = new Set<string>();
  const skippedDuplicates: string[] = [];
  const skippedInvalid: string[] = [];

  for (const worksheet of worksheets) {
    if (worksheet.rows.length < 2) continue;

    // Skip summary/notes sheets automatically unless they have recognizable candidate headers
    const headerRow = worksheet.rows[0] ?? [];
    const columnMap = new Map<number, FieldKey>();
    const rawHeaders: string[] = [];

    headerRow.forEach((cellVal, colIdx) => {
      const text = cleanText(cellVal);
      if (!text) return;
      rawHeaders.push(`${colIdx + 1}:${text}`);
      const mapped = matchHeaderToField(cellVal);
      if (mapped && ![...columnMap.values()].includes(mapped)) {
        columnMap.set(colIdx, mapped);
      }
    });

    if (
      ![...columnMap.values()].includes("name") ||
      ![...columnMap.values()].includes("srNo")
    ) {
      console.log(
        `Skipping sheet "${worksheet.name}" (non-candidate sheet). Headers: [${rawHeaders.slice(0, 6).join(", ")}]`
      );
      continue;
    }

    const sheetCategory = inferCategoryFromSheetName(worksheet.name);
    console.log(
      `Sheet "${worksheet.name}": rows=${worksheet.rows.length - 1}, inferredCategory=${sheetCategory ?? "per-row"}, mappedColumns=[${[...columnMap.entries()].map(([c, k]) => `${c + 1}->${k}`).join(", ")}]`
    );

    for (let r = 1; r < worksheet.rows.length; r++) {
      const row = worksheet.rows[r] ?? [];
      const rowNumber = r + 1;
      const rawRow: Record<string, unknown> = {};
      const fields: Partial<Record<FieldKey, unknown>> = {};

      headerRow.forEach((headerVal, colIdx) => {
        const headerName = cleanText(headerVal) ?? `col_${colIdx + 1}`;
        const val = row[colIdx] ?? "";
        if (val.trim() !== "") {
          rawRow[headerName] = val;
        }
        const fieldKey = columnMap.get(colIdx);
        if (fieldKey) fields[fieldKey] = val;
      });

      // Skip completely empty rows
      if (Object.keys(rawRow).length === 0) continue;

      if (isTruthyDuplicateFlag(fields.duplicateFlag)) {
        skippedDuplicates.push(
          `${worksheet.name}#${rowNumber} (${cleanText(fields.name) ?? ""} — ${cleanText(fields.duplicateFlag) ?? ""})`
        );
        continue;
      }

      const rawName = cleanText(fields.name);
      if (!rawName) {
        skippedInvalid.push(`${worksheet.name}#${rowNumber} (missing name)`);
        continue;
      }

      const category = parseCategory(fields.category) ?? sheetCategory;
      if (!category) {
        skippedInvalid.push(`${worksheet.name}#${rowNumber} ("${rawName}" missing category)`);
        continue;
      }

      const srNo = parseSrNo(fields.srNo);
      const pageNo = parseSrNo(fields.pageNo);
      const { dob, dobRaw, birthYear } = parseDobAndYear(fields.dob, fields.birthYear);
      const heightRaw = cleanText(fields.height);
      const heightInches = parseHeightToInches(heightRaw);
      const remarksRaw = cleanText(fields.remarks);
      const educationRaw = cleanText(fields.education);
      const occupationRaw = cleanText(fields.occupation);
      const address = cleanText(fields.address);
      const subCaste = cleanText(fields.subCaste);
      const incomeRaw = cleanText(fields.income);
      const fatherName = cleanText(fields.fatherName);
      const motherName = cleanText(fields.motherName);
      const maternalFamily = cleanText(fields.maternalFamily);
      const nameFields = buildNameSearchFields(rawName);
      const fatherSearch = buildOptionalSearchFields(fatherName);
      const motherSearch = buildOptionalSearchFields(motherName);
      const maternalSearch = buildOptionalSearchFields(maternalFamily);

      const candidatePhonesParsed = parsePhoneNumbers(fields.mobileNumbers).map((p, idx) => ({
        phone: p.phone,
        phoneRaw: p.phoneRaw,
        label: "candidate" as const,
        isPrimary: idx === 0,
      }));
      const maternalPhonesParsed = parsePhoneNumbers(fields.maternalContact).map((p) => ({
        phone: p.phone,
        phoneRaw: p.phoneRaw,
        label: "maternal" as const,
        isPrimary: false,
      }));

      // Deduplicate phones across candidate + maternal on the same row
      const seenPhone = new Set<string>();
      const mergedPhones = [...candidatePhonesParsed, ...maternalPhonesParsed].filter((p) => {
        if (seenPhone.has(p.phone)) return false;
        seenPhone.add(p.phone);
        return true;
      });

      const primaryPhone = mergedPhones[0]?.phone ?? "";
      const dedupeKey = srNo
        ? `${category}:sr:${srNo}`
        : `${category}:sig:${nameFields.namePhonetic}:${birthYear ?? ""}:${primaryPhone}`;

      if (seenKeys.has(dedupeKey)) {
        skippedDuplicates.push(`${worksheet.name}#${rowNumber} (${dedupeKey})`);
        continue;
      }
      seenKeys.add(dedupeKey);

      records.push({
        sheetName: worksheet.name,
        rowNumber,
        srNo,
        pageNo,
        category,
        nameMr: nameFields.nameMr,
        nameEn: nameFields.nameEn,
        namePhonetic: nameFields.namePhonetic,
        dob,
        dobRaw,
        birthYear,
        heightInches,
        heightRaw,
        maritalStatus: parseMaritalStatus(remarksRaw),
        hasDisability: parseHasDisability(remarksRaw),
        subCaste,
        subCasteNormalized: normalizeSubCaste(subCaste),
        brothersRaw: cleanText(fields.brothers),
        sistersRaw: cleanText(fields.sisters),
        educationRaw,
        educationLevel: parseEducationLevel(educationRaw),
        occupationRaw,
        workCity: extractWorkCity(occupationRaw, address),
        incomeRaw,
        incomeAnnualInr: parseIncomeToAnnualInr(incomeRaw),
        fatherName,
        fatherNameEn: fatherSearch.en,
        fatherNamePhonetic: fatherSearch.phonetic,
        motherName,
        motherNameEn: motherSearch.en,
        motherNamePhonetic: motherSearch.phonetic,
        fatherOccupation: cleanText(fields.fatherOccupation),
        farmLand: cleanText(fields.farmLand),
        address,
        maternalFamily,
        maternalFamilyEn: maternalSearch.en,
        maternalFamilyPhonetic: maternalSearch.phonetic,
        expectationsRaw: cleanText(fields.expectations),
        remarksRaw,
        phones: mergedPhones,
        rawImportData: rawRow,
      });
    }
  }

  const brides = records.filter((r) => r.category === "bride").length;
  const grooms = records.filter((r) => r.category === "groom").length;
  const missingHeight = records.filter((r) => r.heightInches === null).length;
  const missingBirthYear = records.filter((r) => r.birthYear === null).length;
  const missingPhone = records.filter((r) => r.phones.length === 0).length;

  console.log("\n=== Parse Summary ===");
  console.log(`Unique candidates ready: ${records.length} (Brides: ${brides}, Grooms: ${grooms})`);
  console.log(`Skipped duplicates:      ${skippedDuplicates.length}`);
  console.log(`Skipped invalid rows:    ${skippedInvalid.length}`);
  console.log(`Missing height_inches:   ${missingHeight}`);
  console.log(`Missing birth_year:      ${missingBirthYear}`);
  console.log(`Missing phone numbers:   ${missingPhone}`);

  if (skippedDuplicates.length > 0) {
    console.log("Sample skipped duplicates:", skippedDuplicates.slice(0, 10));
  }
  if (skippedInvalid.length > 0) {
    console.log("Sample skipped invalid:", skippedInvalid.slice(0, 10));
  }

  if (dryRun) {
    console.log("\nSample parsed records:");
    console.log(
      records.slice(0, 3).map((r) => ({
        category: r.category,
        srNo: r.srNo,
        nameMr: r.nameMr,
        nameEn: r.nameEn,
        namePhonetic: r.namePhonetic,
        birthYear: r.birthYear,
        heightRaw: r.heightRaw,
        heightInches: r.heightInches,
        workCity: r.workCity,
        incomeAnnualInr: r.incomeAnnualInr,
        phoneCount: r.phones.length,
      }))
    );
    console.log("\nDry run complete — no database writes performed.");
    return;
  }

  const { db, queryClient } = createDbClient();
  let inserted = 0;
  let updated = 0;
  let linkedExisting = 0;

  try {
    await db.transaction(async (tx) => {
      // 1. Upsert catalog record (e.g., Amravati 26-27)
      const [catalogRow] = await tx
        .insert(catalogs)
        .values({
          slug: catalog.slug,
          name: catalog.name,
          nameMr: catalog.nameMr,
          city: catalog.city,
          year: catalog.year,
          sourceFile: catalog.sourceFile,
          updatedAt: new Date(),
        })
        .onConflictDoUpdate({
          target: catalogs.slug,
          set: {
            name: catalog.name,
            nameMr: catalog.nameMr,
            city: catalog.city,
            year: catalog.year,
            sourceFile: catalog.sourceFile,
            updatedAt: new Date(),
          },
        })
        .returning({ id: catalogs.id });

      const catalogId = catalogRow!.id;

      // 2. Upsert candidates & link each to this catalog via catalog_entries
      for (const rec of records) {
        const profileValues = {
          source: "book" as const,
          category: rec.category,
          approvalStatus: "approved" as const,
          isActive: true,
          hideContactUntilMatch: false,
          nameMr: rec.nameMr,
          nameEn: rec.nameEn,
          namePhonetic: rec.namePhonetic,
          dob: rec.dob,
          dobRaw: rec.dobRaw,
          birthYear: rec.birthYear,
          heightInches: rec.heightInches,
          heightRaw: rec.heightRaw,
          maritalStatus: rec.maritalStatus,
          hasDisability: rec.hasDisability,
          subCaste: rec.subCaste,
          subCasteNormalized: rec.subCasteNormalized,
          brothersRaw: rec.brothersRaw,
          sistersRaw: rec.sistersRaw,
          educationRaw: rec.educationRaw,
          educationLevel: rec.educationLevel,
          occupationRaw: rec.occupationRaw,
          workCity: rec.workCity,
          incomeRaw: rec.incomeRaw,
          incomeAnnualInr: rec.incomeAnnualInr,
          fatherName: rec.fatherName,
          fatherNameEn: rec.fatherNameEn,
          fatherNamePhonetic: rec.fatherNamePhonetic,
          motherName: rec.motherName,
          motherNameEn: rec.motherNameEn,
          motherNamePhonetic: rec.motherNamePhonetic,
          fatherOccupation: rec.fatherOccupation,
          farmLand: rec.farmLand,
          address: rec.address,
          maternalFamily: rec.maternalFamily,
          maternalFamilyEn: rec.maternalFamilyEn,
          maternalFamilyPhonetic: rec.maternalFamilyPhonetic,
          expectationsRaw: rec.expectationsRaw,
          remarksRaw: rec.remarksRaw,
          rawImportData: rec.rawImportData,
          updatedAt: new Date(),
        };

        let candidateId: string | null = null;
        let wasLinkedExisting = false;

        // A. Re-seed idempotency: check if this exact catalog + category + sr_no already exists
        if (rec.srNo !== null) {
          const existingEntry = await tx
            .select({ id: catalogEntries.id, candidateId: catalogEntries.candidateId })
            .from(catalogEntries)
            .where(
              and(
                eq(catalogEntries.catalogId, catalogId),
                eq(catalogEntries.category, rec.category),
                eq(catalogEntries.srNo, rec.srNo)
              )
            )
            .limit(1);

          if (existingEntry[0]) {
            candidateId = existingEntry[0].candidateId;
            await tx
              .update(candidateProfiles)
              .set(profileValues)
              .where(eq(candidateProfiles.id, candidateId));
            await tx
              .update(catalogEntries)
              .set({
                pageNo: rec.pageNo,
                rawImportData: rec.rawImportData,
              })
              .where(eq(catalogEntries.id, existingEntry[0].id));
            updated += 1;
          }
        }

        // B. Cross-catalog deduplication: reuse existing candidate if same person appears in another melawa
        if (!candidateId && rec.birthYear !== null && rec.phones.length > 0) {
          const phoneValues = rec.phones.map((p) => p.phone);
          const matchedCandidates = await tx
            .select({ id: candidateProfiles.id })
            .from(candidateProfiles)
            .innerJoin(candidatePhones, eq(candidatePhones.candidateId, candidateProfiles.id))
            .where(
              and(
                eq(candidateProfiles.category, rec.category),
                eq(candidateProfiles.namePhonetic, rec.namePhonetic),
                eq(candidateProfiles.birthYear, rec.birthYear),
                inArray(candidatePhones.phone, phoneValues)
              )
            )
            .limit(1);

          if (matchedCandidates[0]) {
            candidateId = matchedCandidates[0].id;
            wasLinkedExisting = true;
            linkedExisting += 1;
          }
        }

        // C. Insert brand-new candidate profile
        if (!candidateId) {
          const [created] = await tx
            .insert(candidateProfiles)
            .values(profileValues)
            .returning({ id: candidateProfiles.id });
          candidateId = created!.id;
          inserted += 1;
        }

        // Ensure catalog_entries link exists for this catalog
        await tx
          .insert(catalogEntries)
          .values({
            catalogId,
            candidateId,
            category: rec.category,
            srNo: rec.srNo,
            pageNo: rec.pageNo,
            rawImportData: rec.rawImportData,
          })
          .onConflictDoNothing();

        // Replace phone rows on fresh insert / same-catalog re-seed; merge when linking cross-catalog
        if (wasLinkedExisting) {
          const existingPhones = await tx
            .select({ phone: candidatePhones.phone })
            .from(candidatePhones)
            .where(eq(candidatePhones.candidateId, candidateId));
          const existingSet = new Set(existingPhones.map((ep) => ep.phone));
          const newPhones = rec.phones.filter((p) => !existingSet.has(p.phone));
          if (newPhones.length > 0) {
            await tx.insert(candidatePhones).values(
              newPhones.map((p) => ({
                candidateId,
                phone: p.phone,
                phoneRaw: p.phoneRaw,
                label: p.label,
                isPrimary: false,
              }))
            );
          }
        } else {
          await tx.delete(candidatePhones).where(eq(candidatePhones.candidateId, candidateId));
          if (rec.phones.length > 0) {
            await tx.insert(candidatePhones).values(
              rec.phones.map((p) => ({
                candidateId,
                phone: p.phone,
                phoneRaw: p.phoneRaw,
                label: p.label,
                isPrimary: p.isPrimary,
              }))
            );
          }
        }
      }
    });

    const [profileCount] = await db
      .select({ total: sql<number>`count(*)::int` })
      .from(candidateProfiles);
    const [entryCount] = await db
      .select({ total: sql<number>`count(*)::int` })
      .from(catalogEntries);

    console.log(
      `\nSeed complete [${catalog.name} ${catalog.year}]: inserted=${inserted}, updated=${updated}, linked_existing=${linkedExisting}, candidates_total=${profileCount?.total ?? 0}, catalog_entries_total=${entryCount?.total ?? 0}`
    );
  } finally {
    await queryClient.end();
  }
}

main().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});
