import fp from "fastify-plugin";
import { createClerkClient, verifyToken, type ClerkClient } from "@clerk/backend";
import { eq } from "drizzle-orm";
import type { FastifyReply, FastifyRequest } from "fastify";
import type { CurrentUser } from "@soyarik/contracts";
import { candidateProfiles, users, type DbClient } from "@soyarik/db";
import { parsePhoneNumbers } from "@soyarik/domain";

declare module "fastify" {
  interface FastifyInstance {
    clerkClient: ClerkClient | null;
    resolveUserFromToken: (token: string) => Promise<CurrentUser | null>;
    resolveOptionalUser: (request: FastifyRequest) => Promise<CurrentUser | null>;
    requireAuth: (request: FastifyRequest, reply: FastifyReply) => Promise<void>;
    requireAdmin: (request: FastifyRequest, reply: FastifyReply) => Promise<void>;
  }

  interface FastifyRequest {
    currentUser: CurrentUser | null;
  }
}

export interface AuthPluginOptions {
  clerkSecretKey?: string;
}

function extractBearerToken(request: FastifyRequest): string | null {
  const header = request.headers.authorization;
  if (!header) return null;
  const match = header.match(/^Bearer\s+(.+)$/i);
  return match?.[1]?.trim() ?? null;
}

function normalizeClerkPhone(raw: string | undefined): string | null {
  if (!raw) return null;
  return parsePhoneNumbers(raw)[0]?.phone ?? raw.replace(/\D/g, "") ?? null;
}

async function buildCurrentUserResponse(
  db: DbClient,
  userId: string
): Promise<CurrentUser | null> {
  const [userRow] = await db
    .select()
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);

  if (!userRow) return null;

  const [ownedProfile] = await db
    .select({
      id: candidateProfiles.id,
      approvalStatus: candidateProfiles.approvalStatus,
    })
    .from(candidateProfiles)
    .where(eq(candidateProfiles.ownerUserId, userRow.id))
    .limit(1);

  return {
    id: userRow.id,
    clerkUserId: userRow.clerkUserId,
    fullName: userRow.fullName,
    phone: userRow.phone,
    email: userRow.email,
    role: userRow.role,
    accountStatus: userRow.accountStatus,
    preferredLang: userRow.preferredLang,
    avatarUrl: userRow.avatarUrl,
    ownedCandidateId: ownedProfile?.id ?? null,
    ownedCandidateStatus: ownedProfile?.approvalStatus ?? null,
  };
}

async function findOrCreateUserFromClerk(
  db: DbClient,
  clerkClient: ClerkClient,
  clerkUserId: string
): Promise<CurrentUser | null> {
  const [existing] = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.clerkUserId, clerkUserId))
    .limit(1);

  if (existing) {
    return buildCurrentUserResponse(db, existing.id);
  }

  // First time this Clerk user calls our API — sync profile fields
  const clerkUser = await clerkClient.users.getUser(clerkUserId);
  const fullName =
    [clerkUser.firstName, clerkUser.lastName].filter(Boolean).join(" ").trim() ||
    clerkUser.username ||
    "Soyarik Member";

  const primaryPhoneObj =
    clerkUser.phoneNumbers.find((p) => p.id === clerkUser.primaryPhoneNumberId) ??
    clerkUser.phoneNumbers[0];
  const primaryEmailObj =
    clerkUser.emailAddresses.find((e) => e.id === clerkUser.primaryEmailAddressId) ??
    clerkUser.emailAddresses[0];

  const normalizedPhone =
    normalizeClerkPhone(primaryPhoneObj?.phoneNumber) ?? `clerk_${clerkUserId}`;
  const email = primaryEmailObj?.emailAddress ?? null;

  await db
    .insert(users)
    .values({
      clerkUserId,
      fullName,
      phone: normalizedPhone,
      email,
      role: "normal",
      accountStatus: "approved",
      preferredLang: "mr",
      avatarUrl: clerkUser.imageUrl || null,
    })
    .onConflictDoNothing({ target: users.clerkUserId });

  const [synced] = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.clerkUserId, clerkUserId))
    .limit(1);

  return synced ? buildCurrentUserResponse(db, synced.id) : null;
}

export const authPlugin = fp<AuthPluginOptions>(
  async (fastify, opts) => {
    const secretKey = opts.clerkSecretKey;
    const clerkClient = secretKey ? createClerkClient({ secretKey }) : null;

    if (!secretKey) {
      fastify.log.warn("CLERK_SECRET_KEY is not set — protected auth routes will return 503.");
    }

    fastify.decorate("clerkClient", clerkClient);
    fastify.decorateRequest("currentUser", null);

    const resolveUserFromToken = async (token: string): Promise<CurrentUser | null> => {
      if (!token || !secretKey || !clerkClient) return null;
      try {
        const verified = await verifyToken(token, { secretKey });
        const clerkUserId = verified.sub;
        if (!clerkUserId) return null;
        return await findOrCreateUserFromClerk(fastify.db, clerkClient, clerkUserId);
      } catch (err) {
        fastify.log.debug({ err }, "Clerk token verification failed");
        return null;
      }
    };

    fastify.decorate("resolveUserFromToken", resolveUserFromToken);

    // Optional auth resolution: attaches request.currentUser when a valid Bearer token is present
    const resolveCurrentUser = async (request: FastifyRequest): Promise<CurrentUser | null> => {
      if (request.currentUser) return request.currentUser;
      const token = extractBearerToken(request);
      if (!token) return null;
      const user = await resolveUserFromToken(token);
      request.currentUser = user;
      return user;
    };

    fastify.decorate("resolveOptionalUser", resolveCurrentUser);

    fastify.decorate("requireAuth", async (request: FastifyRequest, reply: FastifyReply) => {
      if (!secretKey || !clerkClient) {
        return reply.code(503).send({ error: "Authentication service is not configured" });
      }
      const user = await resolveCurrentUser(request);
      if (!user) {
        return reply.code(401).send({ error: "Authentication required" });
      }
      if (user.accountStatus === "suspended") {
        return reply.code(403).send({ error: "Account is suspended" });
      }
    });

    fastify.decorate("requireAdmin", async (request: FastifyRequest, reply: FastifyReply) => {
      await fastify.requireAuth(request, reply);
      if (reply.sent) return;
      if (request.currentUser?.role !== "admin") {
        return reply.code(403).send({ error: "Admin access required" });
      }
    });
  },
  { name: "auth-plugin", dependencies: ["db-plugin"] }
);
