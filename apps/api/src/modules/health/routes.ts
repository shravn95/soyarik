import { sql } from "drizzle-orm";
import type { FastifyPluginAsync } from "fastify";

export const healthRoutes: FastifyPluginAsync = async (fastify) => {
  // Liveness check — process is up
  fastify.get("/health", async () => {
    return {
      status: "ok",
      service: "soyarik-api",
      uptimeSeconds: Math.round(process.uptime()),
      timestamp: new Date().toISOString(),
    };
  });

  // Readiness check — Postgres connectivity + pg_trgm extension
  fastify.get("/health/db", async (_request, reply) => {
    const startedAt = performance.now();

    try {
      await fastify.db.execute(sql`SELECT 1`);

      const extRows = await fastify.db.execute<{ extname: string }>(
        sql`SELECT extname FROM pg_extension WHERE extname IN ('pg_trgm', 'pgcrypto')`
      );
      const extensions = [...extRows].map((row) => row.extname).sort();
      const latencyMs = Math.round((performance.now() - startedAt) * 100) / 100;

      return {
        status: "ok",
        database: "connected",
        latencyMs,
        extensions,
        timestamp: new Date().toISOString(),
      };
    } catch (err) {
      fastify.log.error({ err }, "Database health check failed");
      return reply.code(503).send({
        status: "error",
        database: "disconnected",
        timestamp: new Date().toISOString(),
      });
    }
  });
};
