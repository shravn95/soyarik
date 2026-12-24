import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

export const DEFAULT_DATABASE_URL =
  "postgresql://soyarik:soyarik_dev@localhost:5432/soyarik";

export function createDbClient(connectionString?: string) {
  const url = connectionString ?? process.env.DATABASE_URL ?? DEFAULT_DATABASE_URL;
  const queryClient = postgres(url, {
    max: 10,
    idle_timeout: 20,
    connect_timeout: 10,
  });
  const db = drizzle(queryClient, { schema });
  return { db, queryClient };
}

export type DbClient = ReturnType<typeof createDbClient>["db"];
