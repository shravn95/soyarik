import "./env";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { and, eq } from "drizzle-orm";
import { createDbClient } from "./client";
import { candidatePhotos, catalogEntries, catalogs } from "./schema";

interface UploadResult {
  public_id: string;
  secure_url: string;
}

function getArg(prefix: string): string | undefined {
  return process.argv
    .slice(2)
    .find((a) => a.startsWith(prefix))
    ?.slice(prefix.length);
}

function hasFlag(flag: string): boolean {
  return process.argv.slice(2).includes(flag);
}

function signParams(params: Record<string, string>, apiSecret: string): string {
  const canonical = Object.keys(params)
    .sort()
    .map((k) => `${k}=${params[k]}`)
    .join("&");
  return createHash("sha1").update(`${canonical}${apiSecret}`).digest("hex");
}

async function uploadToCloudinary(
  cfg: { cloudName: string; apiKey: string; apiSecret: string; folder: string },
  publicId: string,
  jpegBuffer: Buffer
): Promise<UploadResult> {
  const timestamp = String(Math.floor(Date.now() / 1000));
  const paramsToSign = {
    folder: cfg.folder,
    overwrite: "true",
    public_id: publicId,
    timestamp,
  };
  const signature = signParams(paramsToSign, cfg.apiSecret);

  const form = new FormData();
  form.append("file", `data:image/jpeg;base64,${jpegBuffer.toString("base64")}`);
  form.append("api_key", cfg.apiKey);
  form.append("timestamp", timestamp);
  form.append("folder", cfg.folder);
  form.append("public_id", publicId);
  form.append("overwrite", "true");
  form.append("signature", signature);

  const res = await fetch(
    `https://api.cloudinary.com/v1_1/${encodeURIComponent(cfg.cloudName)}/image/upload`,
    { method: "POST", body: form }
  );

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(`Cloudinary HTTP ${res.status}: ${errText.slice(0, 180)}`);
  }

  return res.json() as Promise<UploadResult>;
}

async function main() {
  const catalogSlug = getArg("--catalog-slug=")?.trim() || "amravati-26-27";
  const photosDir = resolve(
    process.cwd(),
    getArg("--dir=")?.trim() || "../../data/extracted_photos"
  );
  const dryRun = hasFlag("--dry-run");
  const overwrite = hasFlag("--overwrite");
  const concurrency = Math.max(1, Math.min(8, Number(getArg("--concurrency=") || "4") || 4));
  const limitArg = getArg("--limit=");
  const limit = limitArg ? Number(limitArg) : undefined;

  const cloudName = process.env.CLOUDINARY_CLOUD_NAME?.trim() || "";
  const apiKey = process.env.CLOUDINARY_API_KEY?.trim() || "";
  const apiSecret = process.env.CLOUDINARY_API_SECRET?.trim() || "";
  const baseFolder = process.env.CLOUDINARY_FOLDER?.trim() || "soyarik";

  if (!dryRun && (!cloudName || !apiKey || !apiSecret)) {
    console.error(
      "Missing CLOUDINARY_CLOUD_NAME / CLOUDINARY_API_KEY / CLOUDINARY_API_SECRET in environment."
    );
    process.exit(1);
  }

  const { db, queryClient } = createDbClient();
  try {
    const [catalog] = await db
      .select({ id: catalogs.id, slug: catalogs.slug, name: catalogs.name })
      .from(catalogs)
      .where(eq(catalogs.slug, catalogSlug))
      .limit(1);

    if (!catalog) {
      throw new Error(`Catalog not found for slug="${catalogSlug}"`);
    }

    const entries = await db
      .select({
        candidateId: catalogEntries.candidateId,
        category: catalogEntries.category,
        srNo: catalogEntries.srNo,
      })
      .from(catalogEntries)
      .where(eq(catalogEntries.catalogId, catalog.id));

    const existingPhotoRows = await db
      .select({ candidateId: candidatePhotos.candidateId, id: candidatePhotos.id })
      .from(candidatePhotos);
    const hasPhoto = new Set(existingPhotoRows.map((r) => r.candidateId));

    const queue = entries
      .filter((e): e is typeof e & { srNo: number } => e.srNo !== null)
      .filter((e) => overwrite || !hasPhoto.has(e.candidateId))
      .sort((a, b) => a.category.localeCompare(b.category) || a.srNo - b.srNo);

    const targets = limit && Number.isFinite(limit) ? queue.slice(0, limit) : queue;

    console.log(
      `Catalog "${catalog.name}" (${catalog.slug}): totalEntries=${entries.length}, alreadyWithPhoto=${hasPhoto.size}, toUpload=${targets.length}, dryRun=${dryRun}, concurrency=${concurrency}`
    );

    if (dryRun) {
      console.log("Sample target files:");
      for (const t of targets.slice(0, 10)) {
        console.log(`  ${t.category}/${String(t.srNo).padStart(3, "0")}.jpg -> candidateId=${t.candidateId}`);
      }
      return;
    }

    let uploaded = 0;
    let missingFile = 0;
    let failed = 0;
    let cursor = 0;

    async function worker() {
      while (cursor < targets.length) {
        const idx = cursor;
        cursor += 1;
        const item = targets[idx]!;
        const fileName = `${String(item.srNo).padStart(3, "0")}.jpg`;
        const filePath = resolve(photosDir, item.category, fileName);

        let buf: Buffer;
        try {
          buf = await readFile(filePath);
        } catch {
          missingFile += 1;
          console.warn(`[MISS] ${item.category}/${fileName}`);
          continue;
        }

        try {
          const folder = `${baseFolder}/${catalogSlug}/${item.category}`;
          const publicId = `${String(item.srNo).padStart(3, "0")}`;
          const result = await uploadToCloudinary(
            { cloudName, apiKey, apiSecret, folder },
            publicId,
            buf
          );
          const optimizedUrl = result.secure_url.replace("/upload/", "/upload/f_auto,q_auto/");

          if (overwrite) {
            await db
              .delete(candidatePhotos)
              .where(
                and(
                  eq(candidatePhotos.candidateId, item.candidateId),
                  eq(candidatePhotos.isPrimary, true)
                )
              );
          }

          await db.insert(candidatePhotos).values({
            candidateId: item.candidateId,
            storageKey: result.public_id,
            url: optimizedUrl,
            isPrimary: true,
            sortOrder: 0,
          });

          uploaded += 1;
          if (uploaded % 25 === 0 || uploaded === targets.length) {
            console.log(`Progress: ${uploaded}/${targets.length} uploaded (failed=${failed}, missing=${missingFile})`);
          }
        } catch (err) {
          failed += 1;
          console.error(
            `[FAIL] ${item.category}/${fileName}:`,
            err instanceof Error ? err.message : err
          );
        }
      }
    }

    await Promise.all(Array.from({ length: concurrency }, () => worker()));

    console.log(
      `\n=== Photo Upload Complete ===\nUploaded: ${uploaded}\nMissing files: ${missingFile}\nFailed: ${failed}`
    );
  } finally {
    await queryClient.end({ timeout: 5 });
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
