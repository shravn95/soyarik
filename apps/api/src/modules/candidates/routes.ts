import type { FastifyPluginAsync } from "fastify";
import { z } from "zod";
import { CandidateSearchQuerySchema, DeckRequestSchema } from "@soyarik/contracts";
import {
  getCandidateById,
  getCandidateDeck,
  getCandidateMeta,
  searchCandidates,
} from "./service";

const CandidateIdParamsSchema = z.object({
  id: z.string().uuid(),
});

export const candidateRoutes: FastifyPluginAsync = async (fastify) => {
  fastify.get("/api/candidates/meta", async () => {
    return getCandidateMeta(fastify.db);
  });

  fastify.post("/api/candidates/deck", async (request, reply) => {
    const parsed = DeckRequestSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({
        error: "Invalid deck request body",
        details: parsed.error.flatten().fieldErrors,
      });
    }
    const user = await fastify.resolveOptionalUser(request);
    const viewer = user ? { userId: user.id, isAdmin: user.role === "admin" } : null;
    return getCandidateDeck(fastify.db, parsed.data, viewer);
  });

  fastify.get("/api/candidates/search", async (request, reply) => {
    const parsed = CandidateSearchQuerySchema.safeParse(request.query);
    if (!parsed.success) {
      return reply.code(400).send({
        error: "Invalid search query parameters",
        details: parsed.error.flatten().fieldErrors,
      });
    }
    const user = await fastify.resolveOptionalUser(request);
    const viewer = user ? { userId: user.id, isAdmin: user.role === "admin" } : null;
    return searchCandidates(fastify.db, parsed.data, viewer);
  });

  fastify.get("/api/candidates/:id", async (request, reply) => {
    const parsed = CandidateIdParamsSchema.safeParse(request.params);
    if (!parsed.success) {
      return reply.code(400).send({ error: "Invalid candidate id" });
    }

    const user = await fastify.resolveOptionalUser(request);
    const viewer = user ? { userId: user.id, isAdmin: user.role === "admin" } : null;
    const candidate = await getCandidateById(fastify.db, parsed.data.id, viewer);
    if (!candidate) {
      return reply.code(404).send({ error: "Candidate not found" });
    }
    return candidate;
  });
};
