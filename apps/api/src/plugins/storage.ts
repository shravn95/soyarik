import { createHash, createHmac, randomUUID } from "node:crypto";
import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import fp from "fastify-plugin";

export interface StoredFileResult {
  storageKey: string;
  url: string;
}

export interface StorageAdapter {
  readonly kind: "local" | "r2";
  saveImage(data: Buffer, ext: "jpg" | "png" | "webp"): Promise<StoredFileResult>;
  readImage(storageKey: string): Promise<{ data: Buffer; contentType: string } | null>;
  deleteImage(storageKey: string): Promise<void>;
}

const __dirname = dirname(fileURLToPath(import.meta.url));
const LOCAL_UPLOADS_DIR = resolve(__dirname, "../../uploads");
const SAFE_KEY_RE = /^[a-f0-9-]+\.(jpg|png|webp)$/;

const CONTENT_TYPES: Record<string, string> = {
  jpg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
};

/**
 * Local disk storage adapter for development.
 */
function createLocalStorageAdapter(): StorageAdapter {
  return {
    kind: "local",
    async saveImage(data, ext) {
      await mkdir(LOCAL_UPLOADS_DIR, { recursive: true });
      const storageKey = `${randomUUID()}.${ext}`;
      await writeFile(resolve(LOCAL_UPLOADS_DIR, storageKey), data);
      return {
        storageKey,
        url: `/api/uploads/${storageKey}`,
      };
    },
    async readImage(storageKey) {
      if (!SAFE_KEY_RE.test(storageKey)) return null;
      const ext = storageKey.split(".").pop() ?? "jpg";
      try {
        const data = await readFile(resolve(LOCAL_UPLOADS_DIR, storageKey));
        return { data, contentType: CONTENT_TYPES[ext] ?? "application/octet-stream" };
      } catch {
        return null;
      }
    },
    async deleteImage(storageKey) {
      if (!SAFE_KEY_RE.test(storageKey)) return;
      try {
        await unlink(resolve(LOCAL_UPLOADS_DIR, storageKey));
      } catch {
        // ignore missing file
      }
    },
  };
}

interface R2Config {
  accountId: string;
  accessKeyId: string;
  secretAccessKey: string;
  bucket: string;
  publicBaseUrl?: string;
}

function sha256Hex(payload: Buffer | string): string {
  return createHash("sha256").update(payload).digest("hex");
}

function hmacSha256(key: Buffer | string, data: string): Buffer {
  return createHmac("sha256", key).update(data).digest();
}

function formatAmzDate(date: Date): { amzDate: string; dateStamp: string } {
  const iso = date.toISOString().replace(/[:-]|\.\d{3}/g, "");
  return { amzDate: iso, dateStamp: iso.slice(0, 8) };
}

function signR2Request(
  cfg: R2Config,
  method: "GET" | "PUT" | "DELETE",
  objectKey: string,
  payload: Buffer | string,
  extraHeaders: Record<string, string> = {}
): { url: string; headers: Record<string, string> } {
  const host = `${cfg.accountId}.r2.cloudflarestorage.com`;
  const canonicalUri = `/${cfg.bucket}/${objectKey}`;
  const region = "auto";
  const service = "s3";
  const { amzDate, dateStamp } = formatAmzDate(new Date());
  const payloadHash = sha256Hex(payload);

  const headersToSign: Record<string, string> = {
    host,
    "x-amz-content-sha256": payloadHash,
    "x-amz-date": amzDate,
    ...Object.fromEntries(
      Object.entries(extraHeaders).map(([k, v]) => [k.toLowerCase(), v.trim()])
    ),
  };

  const sortedHeaderKeys = Object.keys(headersToSign).sort();
  const canonicalHeaders = sortedHeaderKeys.map((k) => `${k}:${headersToSign[k]}\n`).join("");
  const signedHeaders = sortedHeaderKeys.join(";");
  const canonicalRequest = [
    method,
    canonicalUri,
    "",
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join("\n");

  const scope = `${dateStamp}/${region}/${service}/aws4_request`;
  const stringToSign = ["AWS4-HMAC-SHA256", amzDate, scope, sha256Hex(canonicalRequest)].join("\n");

  const kDate = hmacSha256(`AWS4${cfg.secretAccessKey}`, dateStamp);
  const kRegion = hmacSha256(kDate, region);
  const kService = hmacSha256(kRegion, service);
  const kSigning = hmacSha256(kService, "aws4_request");
  const signature = createHmac("sha256", kSigning).update(stringToSign).digest("hex");

  const authorization = `AWS4-HMAC-SHA256 Credential=${cfg.accessKeyId}/${scope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;

  return {
    url: `https://${host}${canonicalUri}`,
    headers: {
      ...extraHeaders,
      "x-amz-content-sha256": payloadHash,
      "x-amz-date": amzDate,
      Authorization: authorization,
    },
  };
}

/**
 * Dependency-free Cloudflare R2 adapter (AWS SigV4 over native fetch).
 * Activated automatically when R2_* env vars are configured in production.
 */
function createR2StorageAdapter(cfg: R2Config): StorageAdapter {
  return {
    kind: "r2",
    async saveImage(data, ext) {
      const storageKey = `${randomUUID()}.${ext}`;
      const contentType = CONTENT_TYPES[ext] ?? "application/octet-stream";
      const signed = signR2Request(cfg, "PUT", storageKey, data, {
        "Content-Type": contentType,
      });

      const res = await fetch(signed.url, {
        method: "PUT",
        headers: signed.headers,
        body: new Uint8Array(data),
      });

      if (!res.ok) {
        throw new Error(`R2 upload failed (${res.status})`);
      }

      const publicBase = cfg.publicBaseUrl?.replace(/\/+$/, "");
      return {
        storageKey,
        url: publicBase ? `${publicBase}/${storageKey}` : `/api/uploads/${storageKey}`,
      };
    },
    async readImage(storageKey) {
      if (!SAFE_KEY_RE.test(storageKey)) return null;
      const signed = signR2Request(cfg, "GET", storageKey, "");
      const res = await fetch(signed.url, { method: "GET", headers: signed.headers });
      if (!res.ok) return null;

      const ext = storageKey.split(".").pop() ?? "jpg";
      const arrayBuf = await res.arrayBuffer();
      return {
        data: Buffer.from(arrayBuf),
        contentType: res.headers.get("content-type") ?? CONTENT_TYPES[ext] ?? "application/octet-stream",
      };
    },
    async deleteImage(storageKey) {
      if (!SAFE_KEY_RE.test(storageKey)) return;
      const signed = signR2Request(cfg, "DELETE", storageKey, "");
      await fetch(signed.url, { method: "DELETE", headers: signed.headers }).catch(() => undefined);
    },
  };
}

function getR2ConfigFromEnv(): R2Config | null {
  const accountId = process.env.R2_ACCOUNT_ID?.trim();
  const accessKeyId = process.env.R2_ACCESS_KEY_ID?.trim();
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY?.trim();
  const bucket = process.env.R2_BUCKET?.trim();

  if (!accountId || !accessKeyId || !secretAccessKey || !bucket) {
    return null;
  }

  return {
    accountId,
    accessKeyId,
    secretAccessKey,
    bucket,
    publicBaseUrl: process.env.R2_PUBLIC_BASE_URL?.trim() || undefined,
  };
}

declare module "fastify" {
  interface FastifyInstance {
    storage: StorageAdapter;
  }
}

export const storagePlugin = fp(
  async (fastify) => {
    const r2Config = getR2ConfigFromEnv();
    const adapter = r2Config ? createR2StorageAdapter(r2Config) : createLocalStorageAdapter();
    fastify.log.info({ storage: adapter.kind }, "Initialized photo storage adapter");
    fastify.decorate("storage", adapter);

    fastify.get<{ Params: { filename: string } }>(
      "/api/uploads/:filename",
      async (request, reply) => {
        const file = await adapter.readImage(request.params.filename);
        if (!file) {
          return reply.code(404).send({ error: "Image not found" });
        }
        return reply
          .header("Content-Type", file.contentType)
          .header("Cache-Control", "public, max-age=86400")
          .send(file.data);
      }
    );
  },
  { name: "storage-plugin" }
);
