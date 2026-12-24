import { and, desc, eq, ne, sql } from "drizzle-orm";
import type { FastifyPluginAsync } from "fastify";
import { z } from "zod";
import {
  ClaimStatusSchema,
  CreateClaimRequestSchema,
  ReviewClaimRequestSchema,
  type ClaimSummary,
} from "@soyarik/contracts";
import { auditLogs, candidateProfiles, profileClaims, users } from "@soyarik/db";

const ClaimIdParamsSchema = z.object({
  id: z.string().uuid(),
});

const AdminClaimsQuerySchema = z.object({
  status: ClaimStatusSchema.optional(),
});

export const claimRoutes: FastifyPluginAsync = async (fastify) => {
  // Submit a claim request for an existing unclaimed book profile
  fastify.post(
    "/api/claims",
    { preHandler: [fastify.requireAuth] },
    async (request, reply) => {
      const parsed = CreateClaimRequestSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({
          error: "Invalid claim request",
          details: parsed.error.flatten().fieldErrors,
        });
      }

      const user = request.currentUser!;
      const { candidateId, claimNote } = parsed.data;

      if (user.ownedCandidateId) {
        return reply
          .code(409)
          .send({ error: "Your account is already linked to a candidate profile" });
      }

      const [candidate] = await fastify.db
        .select({
          id: candidateProfiles.id,
          ownerUserId: candidateProfiles.ownerUserId,
          source: candidateProfiles.source,
        })
        .from(candidateProfiles)
        .where(eq(candidateProfiles.id, candidateId))
        .limit(1);

      if (!candidate) {
        return reply.code(404).send({ error: "Candidate profile not found" });
      }
      if (candidate.ownerUserId) {
        return reply.code(409).send({ error: "This profile has already been claimed" });
      }

      const [existingPending] = await fastify.db
        .select({ id: profileClaims.id })
        .from(profileClaims)
        .where(
          and(
            eq(profileClaims.userId, user.id),
            eq(profileClaims.candidateId, candidateId),
            eq(profileClaims.status, "pending")
          )
        )
        .limit(1);

      if (existingPending) {
        return reply
          .code(409)
          .send({ error: "You already have a pending claim for this profile" });
      }

      const [created] = await fastify.db
        .insert(profileClaims)
        .values({
          userId: user.id,
          candidateId,
          claimNote: claimNote?.trim() || null,
          status: "pending",
        })
        .returning();

      return reply.code(201).send({
        id: created!.id,
        userId: created!.userId,
        candidateId: created!.candidateId,
        claimNote: created!.claimNote,
        status: created!.status,
        adminNote: created!.adminNote,
        reviewedAt: created!.reviewedAt?.toISOString() ?? null,
        createdAt: created!.createdAt.toISOString(),
      } satisfies ClaimSummary);
    }
  );

  // List claims submitted by the current user
  fastify.get(
    "/api/claims/mine",
    { preHandler: [fastify.requireAuth] },
    async (request): Promise<ClaimSummary[]> => {
      const userId = request.currentUser!.id;

      const rows = await fastify.db
        .select({
          id: profileClaims.id,
          userId: profileClaims.userId,
          candidateId: profileClaims.candidateId,
          claimNote: profileClaims.claimNote,
          status: profileClaims.status,
          adminNote: profileClaims.adminNote,
          reviewedAt: profileClaims.reviewedAt,
          createdAt: profileClaims.createdAt,
          candidateNameMr: candidateProfiles.nameMr,
        })
        .from(profileClaims)
        .innerJoin(candidateProfiles, eq(candidateProfiles.id, profileClaims.candidateId))
        .where(eq(profileClaims.userId, userId))
        .orderBy(desc(profileClaims.createdAt));

      return rows.map((r) => ({
        id: r.id,
        userId: r.userId,
        candidateId: r.candidateId,
        claimNote: r.claimNote,
        status: r.status,
        adminNote: r.adminNote,
        reviewedAt: r.reviewedAt?.toISOString() ?? null,
        createdAt: r.createdAt.toISOString(),
        candidateNameMr: r.candidateNameMr,
      }));
    }
  );

  // Admin: list all claim requests (optional status filter)
  fastify.get(
    "/api/admin/claims",
    { preHandler: [fastify.requireAdmin] },
    async (request, reply) => {
      const parsed = AdminClaimsQuerySchema.safeParse(request.query);
      if (!parsed.success) {
        return reply.code(400).send({ error: "Invalid status filter" });
      }

      const whereClause = parsed.data.status
        ? eq(profileClaims.status, parsed.data.status)
        : undefined;

      const rows = await fastify.db
        .select({
          id: profileClaims.id,
          userId: profileClaims.userId,
          candidateId: profileClaims.candidateId,
          claimNote: profileClaims.claimNote,
          status: profileClaims.status,
          adminNote: profileClaims.adminNote,
          reviewedAt: profileClaims.reviewedAt,
          createdAt: profileClaims.createdAt,
          requesterName: users.fullName,
          requesterPhone: users.phone,
          candidateNameMr: candidateProfiles.nameMr,
        })
        .from(profileClaims)
        .innerJoin(users, eq(users.id, profileClaims.userId))
        .innerJoin(candidateProfiles, eq(candidateProfiles.id, profileClaims.candidateId))
        .where(whereClause)
        .orderBy(
          sql`CASE WHEN ${profileClaims.status} = 'pending' THEN 0 ELSE 1 END ASC`,
          desc(profileClaims.createdAt)
        );

      return rows.map(
        (r): ClaimSummary => ({
          id: r.id,
          userId: r.userId,
          candidateId: r.candidateId,
          claimNote: r.claimNote,
          status: r.status,
          adminNote: r.adminNote,
          reviewedAt: r.reviewedAt?.toISOString() ?? null,
          createdAt: r.createdAt.toISOString(),
          requesterName: r.requesterName,
          requesterPhone: r.requesterPhone,
          candidateNameMr: r.candidateNameMr,
        })
      );
    }
  );

  // Admin: approve or reject a pending claim request atomically
  fastify.patch(
    "/api/admin/claims/:id",
    { preHandler: [fastify.requireAdmin] },
    async (request, reply) => {
      const params = ClaimIdParamsSchema.safeParse(request.params);
      const body = ReviewClaimRequestSchema.safeParse(request.body);
      if (!params.success || !body.success) {
        return reply.code(400).send({ error: "Invalid claim review payload" });
      }

      const adminUser = request.currentUser!;
      const claimId = params.data.id;
      const { decision, adminNote } = body.data;

      try {
        const result = await fastify.db.transaction(async (tx) => {
          const [claim] = await tx
            .select()
            .from(profileClaims)
            .where(eq(profileClaims.id, claimId))
            .limit(1);

          if (!claim) {
            return { status: 404 as const, error: "Claim request not found" };
          }
          if (claim.status !== "pending") {
            return { status: 409 as const, error: `Claim has already been ${claim.status}` };
          }

          const now = new Date();

          if (decision === "approved") {
            const [candidate] = await tx
              .select({
                id: candidateProfiles.id,
                ownerUserId: candidateProfiles.ownerUserId,
              })
              .from(candidateProfiles)
              .where(eq(candidateProfiles.id, claim.candidateId))
              .limit(1);

            if (!candidate) {
              return { status: 404 as const, error: "Candidate profile not found" };
            }
            if (candidate.ownerUserId) {
              return { status: 409 as const, error: "This profile is already claimed" };
            }

            const [existingOwned] = await tx
              .select({ id: candidateProfiles.id })
              .from(candidateProfiles)
              .where(eq(candidateProfiles.ownerUserId, claim.userId))
              .limit(1);

            if (existingOwned) {
              return {
                status: 409 as const,
                error: "This user already owns another candidate profile",
              };
            }

            // Link candidate profile to requester
            await tx
              .update(candidateProfiles)
              .set({ ownerUserId: claim.userId, updatedAt: now })
              .where(eq(candidateProfiles.id, claim.candidateId));

            // Promote user to candidate (preserve admin role if they already are one)
            const [requester] = await tx
              .select({ role: users.role })
              .from(users)
              .where(eq(users.id, claim.userId))
              .limit(1);
            if (requester && requester.role === "normal") {
              await tx
                .update(users)
                .set({ role: "candidate", updatedAt: now })
                .where(eq(users.id, claim.userId));
            }

            // Auto-reject any competing pending claims for the same candidate
            await tx
              .update(profileClaims)
              .set({
                status: "rejected",
                reviewedBy: adminUser.id,
                reviewedAt: now,
                adminNote: "Another claim for this profile was approved.",
              })
              .where(
                and(
                  eq(profileClaims.candidateId, claim.candidateId),
                  eq(profileClaims.status, "pending"),
                  ne(profileClaims.id, claim.id)
                )
              );
          }

          const [updated] = await tx
            .update(profileClaims)
            .set({
              status: decision,
              reviewedBy: adminUser.id,
              reviewedAt: now,
              adminNote: adminNote?.trim() || null,
            })
            .where(eq(profileClaims.id, claim.id))
            .returning();

          await tx.insert(auditLogs).values({
            actorUserId: adminUser.id,
            action: decision === "approved" ? "claim.approved" : "claim.rejected",
            entityType: "profile_claim",
            entityId: claim.id,
            meta: {
              candidateId: claim.candidateId,
              requesterUserId: claim.userId,
              adminNote: adminNote?.trim() || null,
            },
          });

          return {
            status: 200 as const,
            data: {
              id: updated!.id,
              userId: updated!.userId,
              candidateId: updated!.candidateId,
              claimNote: updated!.claimNote,
              status: updated!.status,
              adminNote: updated!.adminNote,
              reviewedAt: updated!.reviewedAt?.toISOString() ?? null,
              createdAt: updated!.createdAt.toISOString(),
            } satisfies ClaimSummary,
          };
        });

        if (result.status !== 200) {
          return reply.code(result.status).send({ error: result.error });
        }
        return result.data;
      } catch (err) {
        fastify.log.error({ err }, "Failed to review claim");
        return reply.code(500).send({ error: "Failed to review claim" });
      }
    }
  );
};
