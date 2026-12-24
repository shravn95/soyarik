import fp from "fastify-plugin";
import { createDbClient, type DbClient } from "@soyarik/db";

declare module "fastify" {
  interface FastifyInstance {
    db: DbClient;
  }
}

export interface DbPluginOptions {
  connectionString: string;
}

export const dbPlugin = fp<DbPluginOptions>(
  async (fastify, opts) => {
    const { db, queryClient } = createDbClient(opts.connectionString);
    fastify.decorate("db", db);

    fastify.addHook("onClose", async () => {
      await queryClient.end({ timeout: 5 });
    });
  },
  { name: "db-plugin" }
);
