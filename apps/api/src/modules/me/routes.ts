import { and, asc, desc, eq } from "drizzle-orm";
import type { FastifyPluginAsync } from "fastify";
import { z } from "zod";
import {
  PartnerPreferencesSchema,
  UpdateShortlistNoteSchema,
  UpsertSwipeRequestSchema,
  type MatchEvent,
  type MeMatchState,
  type ShortlistRecord,
} from "@soyarik/contracts";
import {
  candidateProfiles,
  conversations,
  matches,
  shortlists,
  swipes,
  userPreferences,
  users,
} from "@soyarik/db";

const CandidateIdParamSchema = z.object({
  candidateId: z.string().uuid(),
});

async function candidateExists(
  db: Parameters<FastifyPluginAsync>[0]["db"],
  candidateId: string
): Promise<boolean> {
  const [row] = await db
    .select({ id: candidateProfiles.id })
    .from(candidateProfiles)
    .where(eq(candidateProfiles.id, candidateId))
    .limit(1);
  return Boolean(row);
}

export const meRoutes: FastifyPluginAsync = async (fastify) => {
  // Hydrate all user matchmaking state in one request
  fastify.get(
    "/api/me/match-state",
    { preHandler: [fastify.requireAuth] },
    async (request): Promise<MeMatchState> => {
      const userId = request.currentUser!.id;

      const [prefRows, swipeRows, shortlistRows] = await Promise.all([
        fastify.db
          .select()
          .from(userPreferences)
          .where(eq(userPreferences.userId, userId))
          .limit(1),
        fastify.db
          .select({
            candidateId: swipes.candidateId,
            action: swipes.action,
            updatedAt: swipes.updatedAt,
          })
          .from(swipes)
          .where(eq(swipes.actorUserId, userId))
          .orderBy(asc(swipes.updatedAt), asc(swipes.createdAt)),
        fastify.db
          .select({
            candidateId: shortlists.candidateId,
            familyNote: shortlists.familyNote,
            createdAt: shortlists.createdAt,
          })
          .from(shortlists)
          .where(eq(shortlists.actorUserId, userId)),
      ]);

      const pref = prefRows[0];
      const shortlistMap: Record<string, ShortlistRecord> = {};
      for (const s of shortlistRows) {
        shortlistMap[s.candidateId] = {
          candidateId: s.candidateId,
          note: s.familyNote ?? "",
          at: s.createdAt.getTime(),
        };
      }

      return {
        preferences: pref
          ? {
              targetCategory: pref.targetCategory,
              preferredCatalogSlugs: pref.preferredCatalogSlugs,
              minBirthYear: pref.minBirthYear,
              maxBirthYear: pref.maxBirthYear,
              minHeightInches: pref.minHeightInches,
              maxHeightInches: pref.maxHeightInches,
              preferredSubCastes: pref.preferredSubCastes,
              preferredCities: pref.preferredCities,
              minEducationLevel: pref.minEducationLevel,
              minIncomeAnnualInr: pref.minIncomeAnnualInr,
              acceptRemarriage: pref.acceptRemarriage,
              acceptDisability: pref.acceptDisability,
            }
          : null,
        swipes: swipeRows.map((s) => ({
          candidateId: s.candidateId,
          action: s.action,
          at: s.updatedAt.getTime(),
        })),
        shortlists: shortlistMap,
      };
    }
  );

  // Upsert partner expectations
  fastify.put(
    "/api/me/preferences",
    { preHandler: [fastify.requireAuth] },
    async (request, reply) => {
      const parsed = PartnerPreferencesSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({
          error: "Invalid preferences payload",
          details: parsed.error.flatten().fieldErrors,
        });
      }

      const userId = request.currentUser!.id;
      const p = parsed.data;
      const values = {
        userId,
        targetCategory: p.targetCategory,
        preferredCatalogSlugs: p.preferredCatalogSlugs,
        minBirthYear: p.minBirthYear,
        maxBirthYear: p.maxBirthYear,
        minHeightInches: p.minHeightInches,
        maxHeightInches: p.maxHeightInches,
        preferredSubCastes: p.preferredSubCastes,
        preferredCities: p.preferredCities,
        minEducationLevel: p.minEducationLevel,
        minIncomeAnnualInr: p.minIncomeAnnualInr,
        acceptRemarriage: p.acceptRemarriage,
        acceptDisability: p.acceptDisability,
        updatedAt: new Date(),
      };

      await fastify.db
        .insert(userPreferences)
        .values(values)
        .onConflictDoUpdate({
          target: userPreferences.userId,
          set: {
            targetCategory: values.targetCategory,
            preferredCatalogSlugs: values.preferredCatalogSlugs,
            minBirthYear: values.minBirthYear,
            maxBirthYear: values.maxBirthYear,
            minHeightInches: values.minHeightInches,
            maxHeightInches: values.maxHeightInches,
            preferredSubCastes: values.preferredSubCastes,
            preferredCities: values.preferredCities,
            minEducationLevel: values.minEducationLevel,
            minIncomeAnnualInr: values.minIncomeAnnualInr,
            acceptRemarriage: values.acceptRemarriage,
            acceptDisability: values.acceptDisability,
            updatedAt: values.updatedAt,
          },
        });

      return p;
    }
  );

  // Upsert a swipe (like or pass)
  fastify.post(
    "/api/me/swipes",
    { preHandler: [fastify.requireAuth] },
    async (request, reply) => {
      const parsed = UpsertSwipeRequestSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({
          error: "Invalid swipe payload",
          details: parsed.error.flatten().fieldErrors,
        });
      }

      const userId = request.currentUser!.id;
      const { candidateId, action } = parsed.data;

      if (!(await candidateExists(fastify.db, candidateId))) {
        return reply.code(404).send({ error: "Candidate not found" });
      }

      const now = new Date();
      await fastify.db
        .insert(swipes)
        .values({
          actorUserId: userId,
          candidateId,
          action,
          createdAt: now,
          updatedAt: now,
        })
        .onConflictDoUpdate({
          target: [swipes.actorUserId, swipes.candidateId],
          set: { action, updatedAt: now },
        });

      let matchEvent: MatchEvent | null = null;

      // Mutual-like detection: only triggers when both profiles are linked to user accounts
      if (action === "like") {
        const myCandidateId = request.currentUser!.ownedCandidateId;
        const [target] = await fastify.db
          .select({
            id: candidateProfiles.id,
            ownerUserId: candidateProfiles.ownerUserId,
            nameMr: candidateProfiles.nameMr,
          })
          .from(candidateProfiles)
          .where(eq(candidateProfiles.id, candidateId))
          .limit(1);

        if (
          myCandidateId &&
          target?.ownerUserId &&
          target.ownerUserId !== userId
        ) {
          const [reciprocal] = await fastify.db
            .select({ id: swipes.id })
            .from(swipes)
            .where(
              and(
                eq(swipes.actorUserId, target.ownerUserId),
                eq(swipes.candidateId, myCandidateId),
                eq(swipes.action, "like")
              )
            )
            .limit(1);

          if (reciprocal) {
            const [userAId, userBId] =
              userId < target.ownerUserId
                ? [userId, target.ownerUserId]
                : [target.ownerUserId, userId];
            const candidateAId = userAId === userId ? myCandidateId : target.id;
            const candidateBId = userAId === userId ? target.id : myCandidateId;

            await fastify.db
              .insert(matches)
              .values({ userAId, userBId, candidateAId, candidateBId, status: "active" })
              .onConflictDoNothing({ target: [matches.userAId, matches.userBId] });

            await fastify.db
              .insert(conversations)
              .values({ participantAId: userAId, participantBId: userBId, candidateContextId: target.id })
              .onConflictDoNothing({
                target: [conversations.participantAId, conversations.participantBId],
              });

            const [[matchRow], [convRow], [peerUser]] = await Promise.all([
              fastify.db
                .select({ id: matches.id })
                .from(matches)
                .where(and(eq(matches.userAId, userAId), eq(matches.userBId, userBId)))
                .limit(1),
              fastify.db
                .select({ id: conversations.id })
                .from(conversations)
                .where(
                  and(
                    eq(conversations.participantAId, userAId),
                    eq(conversations.participantBId, userBId)
                  )
                )
                .limit(1),
              fastify.db
                .select({ fullName: users.fullName })
                .from(users)
                .where(eq(users.id, target.ownerUserId))
                .limit(1),
            ]);

            if (matchRow && convRow) {
              matchEvent = {
                matchId: matchRow.id,
                conversationId: convRow.id,
                candidateId: target.id,
                candidateNameMr: target.nameMr,
                peerName: peerUser?.fullName ?? target.nameMr,
              };
            }
          }
        }
      }

      return { candidateId, action, at: now.getTime(), match: matchEvent };
    }
  );

  // Undo the most recent swipe
  fastify.delete(
    "/api/me/swipes/last",
    { preHandler: [fastify.requireAuth] },
    async (request) => {
      const userId = request.currentUser!.id;
      const [latest] = await fastify.db
        .select({
          id: swipes.id,
          candidateId: swipes.candidateId,
          action: swipes.action,
          updatedAt: swipes.updatedAt,
        })
        .from(swipes)
        .where(eq(swipes.actorUserId, userId))
        .orderBy(desc(swipes.updatedAt), desc(swipes.createdAt))
        .limit(1);

      if (!latest) return { undone: null };

      await fastify.db.delete(swipes).where(eq(swipes.id, latest.id));
      return {
        undone: {
          candidateId: latest.candidateId,
          action: latest.action,
          at: latest.updatedAt.getTime(),
        },
      };
    }
  );

  // Clear all swipes ("Start over")
  fastify.delete(
    "/api/me/swipes",
    { preHandler: [fastify.requireAuth] },
    async (request) => {
      const userId = request.currentUser!.id;
      await fastify.db.delete(swipes).where(eq(swipes.actorUserId, userId));
      return { cleared: true };
    }
  );

  // Add to shortlist (idempotent)
  fastify.put(
    "/api/me/shortlists/:candidateId",
    { preHandler: [fastify.requireAuth] },
    async (request, reply) => {
      const params = CandidateIdParamSchema.safeParse(request.params);
      if (!params.success) {
        return reply.code(400).send({ error: "Invalid candidateId" });
      }

      const userId = request.currentUser!.id;
      const { candidateId } = params.data;

      if (!(await candidateExists(fastify.db, candidateId))) {
        return reply.code(404).send({ error: "Candidate not found" });
      }

      const now = new Date();
      await fastify.db
        .insert(shortlists)
        .values({
          actorUserId: userId,
          candidateId,
          familyNote: "",
          createdAt: now,
          updatedAt: now,
        })
        .onConflictDoNothing({
          target: [shortlists.actorUserId, shortlists.candidateId],
        });

      const [row] = await fastify.db
        .select({
          candidateId: shortlists.candidateId,
          familyNote: shortlists.familyNote,
          createdAt: shortlists.createdAt,
        })
        .from(shortlists)
        .where(
          and(eq(shortlists.actorUserId, userId), eq(shortlists.candidateId, candidateId))
        )
        .limit(1);

      return {
        candidateId,
        note: row?.familyNote ?? "",
        at: row ? row.createdAt.getTime() : now.getTime(),
      };
    }
  );

  // Update shortlist family review note
  fastify.patch(
    "/api/me/shortlists/:candidateId",
    { preHandler: [fastify.requireAuth] },
    async (request, reply) => {
      const params = CandidateIdParamSchema.safeParse(request.params);
      const body = UpdateShortlistNoteSchema.safeParse(request.body);
      if (!params.success || !body.success) {
        return reply.code(400).send({ error: "Invalid shortlist update request" });
      }

      const userId = request.currentUser!.id;
      const { candidateId } = params.data;

      const updated = await fastify.db
        .update(shortlists)
        .set({ familyNote: body.data.note, updatedAt: new Date() })
        .where(
          and(eq(shortlists.actorUserId, userId), eq(shortlists.candidateId, candidateId))
        )
        .returning({ candidateId: shortlists.candidateId });

      if (!updated[0]) {
        return reply.code(404).send({ error: "Shortlist entry not found" });
      }

      return { candidateId, note: body.data.note };
    }
  );

  // Remove from shortlist
  fastify.delete(
    "/api/me/shortlists/:candidateId",
    { preHandler: [fastify.requireAuth] },
    async (request, reply) => {
      const params = CandidateIdParamSchema.safeParse(request.params);
      if (!params.success) {
        return reply.code(400).send({ error: "Invalid candidateId" });
      }

      const userId = request.currentUser!.id;
      await fastify.db
        .delete(shortlists)
        .where(
          and(
            eq(shortlists.actorUserId, userId),
            eq(shortlists.candidateId, params.data.candidateId)
          )
        );

      return { removed: true };
    }
  );
};
