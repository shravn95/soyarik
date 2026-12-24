import { eq } from "drizzle-orm";
import type { FastifyPluginAsync } from "fastify";
import { SyncUserProfileSchema } from "@soyarik/contracts";
import { users } from "@soyarik/db";

export const authRoutes: FastifyPluginAsync = async (fastify) => {
  fastify.get(
    "/api/auth/me",
    { preHandler: [fastify.requireAuth] },
    async (request) => {
      return request.currentUser;
    }
  );

  fastify.patch(
    "/api/auth/me",
    { preHandler: [fastify.requireAuth] },
    async (request, reply) => {
      const parsed = SyncUserProfileSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({
          error: "Invalid profile update payload",
          details: parsed.error.flatten().fieldErrors,
        });
      }

      const currentUser = request.currentUser!;
      const updateSet: Partial<typeof users.$inferInsert> = {
        fullName: parsed.data.fullName,
        updatedAt: new Date(),
      };
      if (parsed.data.preferredLang) {
        updateSet.preferredLang = parsed.data.preferredLang;
      }

      await fastify.db
        .update(users)
        .set(updateSet)
        .where(eq(users.id, currentUser.id));

      return {
        ...currentUser,
        fullName: parsed.data.fullName,
        preferredLang: parsed.data.preferredLang ?? currentUser.preferredLang,
      };
    }
  );
};
