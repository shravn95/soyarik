import "./env";
import { readFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createDbClient } from "./client";

const __dirname = dirname(fileURLToPath(import.meta.url));

async function main() {
  const sqlPath = resolve(__dirname, "sql/0001_indexes.sql");
  const sqlContent = await readFile(sqlPath, "utf8");
  const { queryClient } = createDbClient();

  try {
    await queryClient.unsafe(sqlContent);
    console.log("Applied PostgreSQL extensions (pgcrypto, pg_trgm) and indexes.");
  } finally {
    await queryClient.end();
  }
}

main().catch((err) => {
  console.error("Failed to apply indexes:", err);
  process.exit(1);
});
