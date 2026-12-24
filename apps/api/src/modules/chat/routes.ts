import { and, asc, desc, eq, isNull, ne, or, sql } from "drizzle-orm";
import type { FastifyPluginAsync } from "fastify";
import { z } from "zod";
import {
  SendMessageRequestSchema,
  StartConversationRequestSchema,
  type ChatMessage,
  type ConversationSummary,
} from "@soyarik/contracts";
import {
  candidateProfiles,
  conversations,
  messages,
  users,
} from "@soyarik/db";
import { chatHub } from "./hub";

const ConversationIdParamSchema = z.object({
  id: z.string().uuid(),
});

function sortPair(a: string, b: string): [string, string] {
  return a < b ? [a, b] : [b, a];
}

export const chatRoutes: FastifyPluginAsync = async (fastify) => {
  // List all conversations for signed-in user
  fastify.get(
    "/api/conversations",
    { preHandler: [fastify.requireAuth] },
    async (request): Promise<ConversationSummary[]> => {
      const me = request.currentUser!.id;

      const convRows = await fastify.db
        .select()
        .from(conversations)
        .where(
          or(
            eq(conversations.participantAId, me),
            eq(conversations.participantBId, me)
          )
        )
        .orderBy(sql`${conversations.lastMessageAt} DESC NULLS LAST`, desc(conversations.createdAt));

      const results: ConversationSummary[] = [];

      for (const conv of convRows) {
        const peerId = conv.participantAId === me ? conv.participantBId : conv.participantAId;

        const [[peerUser], [peerProfile], [lastMsg], [unreadRow]] = await Promise.all([
          fastify.db
            .select({ fullName: users.fullName })
            .from(users)
            .where(eq(users.id, peerId))
            .limit(1),
          fastify.db
            .select({ id: candidateProfiles.id, nameMr: candidateProfiles.nameMr })
            .from(candidateProfiles)
            .where(eq(candidateProfiles.ownerUserId, peerId))
            .limit(1),
          fastify.db
            .select({ body: messages.body, createdAt: messages.createdAt })
            .from(messages)
            .where(eq(messages.conversationId, conv.id))
            .orderBy(desc(messages.createdAt))
            .limit(1),
          fastify.db
            .select({ cnt: sql<number>`count(*)::int` })
            .from(messages)
            .where(
              and(
                eq(messages.conversationId, conv.id),
                ne(messages.senderId, me),
                isNull(messages.readAt)
              )
            ),
        ]);

        results.push({
          id: conv.id,
          peerUserId: peerId,
          peerName: peerUser?.fullName ?? "Soyarik Member",
          peerCandidateId: peerProfile?.id ?? null,
          peerCandidateNameMr: peerProfile?.nameMr ?? null,
          lastMessageBody: lastMsg?.body ?? null,
          lastMessageAt: lastMsg?.createdAt.toISOString() ?? conv.lastMessageAt?.toISOString() ?? null,
          unreadCount: unreadRow?.cnt ?? 0,
        });
      }

      return results;
    }
  );

  // Start or retrieve a 1-on-1 conversation with a claimed/self candidate profile owner
  fastify.post(
    "/api/conversations",
    { preHandler: [fastify.requireAuth] },
    async (request, reply) => {
      const parsed = StartConversationRequestSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({ error: "Invalid conversation request" });
      }

      const me = request.currentUser!.id;
      const { candidateId } = parsed.data;

      const [candidate] = await fastify.db
        .select({
          id: candidateProfiles.id,
          ownerUserId: candidateProfiles.ownerUserId,
          nameMr: candidateProfiles.nameMr,
        })
        .from(candidateProfiles)
        .where(eq(candidateProfiles.id, candidateId))
        .limit(1);

      if (!candidate) return reply.code(404).send({ error: "Candidate not found" });
      if (!candidate.ownerUserId) {
        return reply.code(409).send({
          error: "This book profile has not been claimed yet. Please contact via phone.",
        });
      }
      if (candidate.ownerUserId === me) {
        return reply.code(400).send({ error: "You cannot message your own profile" });
      }

      const [participantAId, participantBId] = sortPair(me, candidate.ownerUserId);

      await fastify.db
        .insert(conversations)
        .values({
          participantAId,
          participantBId,
          candidateContextId: candidate.id,
        })
        .onConflictDoNothing({
          target: [conversations.participantAId, conversations.participantBId],
        });

      const [conv] = await fastify.db
        .select({ id: conversations.id })
        .from(conversations)
        .where(
          and(
            eq(conversations.participantAId, participantAId),
            eq(conversations.participantBId, participantBId)
          )
        )
        .limit(1);

      return { conversationId: conv!.id };
    }
  );

  // Get messages in a conversation (and mark peer messages as read)
  fastify.get(
    "/api/conversations/:id/messages",
    { preHandler: [fastify.requireAuth] },
    async (request, reply) => {
      const params = ConversationIdParamSchema.safeParse(request.params);
      if (!params.success) return reply.code(400).send({ error: "Invalid conversation id" });

      const me = request.currentUser!.id;
      const [conv] = await fastify.db
        .select()
        .from(conversations)
        .where(eq(conversations.id, params.data.id))
        .limit(1);

      if (!conv) return reply.code(404).send({ error: "Conversation not found" });
      if (conv.participantAId !== me && conv.participantBId !== me) {
        return reply.code(403).send({ error: "Forbidden" });
      }

      // Mark unread incoming messages as read
      await fastify.db
        .update(messages)
        .set({ readAt: new Date() })
        .where(
          and(
            eq(messages.conversationId, conv.id),
            ne(messages.senderId, me),
            isNull(messages.readAt)
          )
        );

      const rows = await fastify.db
        .select()
        .from(messages)
        .where(eq(messages.conversationId, conv.id))
        .orderBy(asc(messages.createdAt))
        .limit(200);

      return rows.map(
        (m): ChatMessage => ({
          id: m.id,
          conversationId: m.conversationId,
          senderId: m.senderId,
          body: m.body,
          messageType: m.messageType,
          readAt: m.readAt?.toISOString() ?? null,
          createdAt: m.createdAt.toISOString(),
        })
      );
    }
  );

  // Send a message and broadcast over WebSocket hub
  fastify.post(
    "/api/conversations/:id/messages",
    { preHandler: [fastify.requireAuth] },
    async (request, reply) => {
      const params = ConversationIdParamSchema.safeParse(request.params);
      const body = SendMessageRequestSchema.safeParse(request.body);
      if (!params.success || !body.success) {
        return reply.code(400).send({ error: "Invalid message payload" });
      }

      const me = request.currentUser!.id;
      const [conv] = await fastify.db
        .select()
        .from(conversations)
        .where(eq(conversations.id, params.data.id))
        .limit(1);

      if (!conv) return reply.code(404).send({ error: "Conversation not found" });
      if (conv.participantAId !== me && conv.participantBId !== me) {
        return reply.code(403).send({ error: "Forbidden" });
      }

      const now = new Date();
      const [created] = await fastify.db
        .insert(messages)
        .values({
          conversationId: conv.id,
          senderId: me,
          body: body.data.body,
          messageType: "text",
          createdAt: now,
        })
        .returning();

      await fastify.db
        .update(conversations)
        .set({ lastMessageAt: now })
        .where(eq(conversations.id, conv.id));

      const dto: ChatMessage = {
        id: created!.id,
        conversationId: created!.conversationId,
        senderId: created!.senderId,
        body: created!.body,
        messageType: created!.messageType,
        readAt: null,
        createdAt: created!.createdAt.toISOString(),
      };

      chatHub.emitToUsers([conv.participantAId, conv.participantBId], {
        type: "chat.message",
        message: dto,
      });

      return reply.code(201).send(dto);
    }
  );

  // Lightweight endpoint to mark peer messages as read while a thread stays open live
  fastify.post(
    "/api/conversations/:id/read",
    { preHandler: [fastify.requireAuth] },
    async (request, reply) => {
      const params = ConversationIdParamSchema.safeParse(request.params);
      if (!params.success) return reply.code(400).send({ error: "Invalid conversation id" });

      const me = request.currentUser!.id;
      const [conv] = await fastify.db
        .select({
          id: conversations.id,
          participantAId: conversations.participantAId,
          participantBId: conversations.participantBId,
        })
        .from(conversations)
        .where(eq(conversations.id, params.data.id))
        .limit(1);

      if (!conv) return reply.code(404).send({ error: "Conversation not found" });
      if (conv.participantAId !== me && conv.participantBId !== me) {
        return reply.code(403).send({ error: "Forbidden" });
      }

      await fastify.db
        .update(messages)
        .set({ readAt: new Date() })
        .where(
          and(
            eq(messages.conversationId, conv.id),
            ne(messages.senderId, me),
            isNull(messages.readAt)
          )
        );

      return { ok: true };
    }
  );

  // Real-time WebSocket endpoint authenticated via Clerk token query param
  fastify.get("/api/ws/chat", { websocket: true }, async (socket, request) => {
    let userId: string | null = null;
    let closed = false;
    let isAlive = true;
    let pingTimer: NodeJS.Timeout | null = null;

    const cleanup = () => {
      if (closed) return;
      closed = true;
      if (pingTimer) {
        clearInterval(pingTimer);
        pingTimer = null;
      }
      if (userId) {
        chatHub.unregister(userId, socket);
      }
    };

    // Attach listeners immediately before any async work so early resets never leak.
    socket.on("close", cleanup);
    socket.on("error", cleanup);
    socket.on("pong", () => {
      isAlive = true;
    });

    const query = request.query as { token?: string };
    const token = query.token;

    if (!token) {
      socket.close(1008, "Authentication required");
      return;
    }

    const user = await fastify.resolveUserFromToken(token);
    if (!user) {
      if (!closed && socket.readyState === 1) {
        socket.close(1008, "Authentication failed");
      }
      return;
    }

    if (user.accountStatus === "suspended") {
      if (!closed && socket.readyState === 1) {
        socket.close(1008, "Account suspended");
      }
      return;
    }

    if (closed || socket.readyState !== 1) return;

    userId = user.id;
    chatHub.register(userId, socket);

    try {
      socket.send(JSON.stringify({ type: "chat.connected", userId }));
    } catch {
      cleanup();
      return;
    }

    pingTimer = setInterval(() => {
      if (closed || socket.readyState !== 1) {
        cleanup();
        return;
      }
      if (!isAlive) {
        socket.terminate();
        cleanup();
        return;
      }
      isAlive = false;
      try {
        socket.ping();
      } catch {
        cleanup();
      }
    }, 25_000);
  });
};
