import { resolve } from "node:path";
import { config as loadDotenv } from "dotenv";
import { defineConfig } from "drizzle-kit";

// Load repo-root .env without import.meta.url (drizzle-kit evaluates configs via CJS loader)
loadDotenv({ path: resolve(process.cwd(), "../../.env") });

export default defineConfig({
  schema: "./src/schema.ts",
  out: "./drizzle",
  dialect: "postgresql",
  dbCredentials: {
    url: process.env.DATABASE_URL ?? "postgresql://soyarik:soyarik_dev@localhost:5432/soyarik",
  },
  strict: true,
  verbose: true,
});
