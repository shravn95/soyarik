import { z } from "zod";
import { MessageTypeSchema } from "./enums";

export const MatchEventSchema = z.object({
  matchId: z.string().uuid(),
  conversationId: z.string().uuid(),
  candidateId: z.string().uuid(),
  candidateNameMr: z.string(),
  peerName: z.string(),
});
export type MatchEvent = z.infer<typeof MatchEventSchema>;

export const ConversationSummarySchema = z.object({
  id: z.string().uuid(),
  peerUserId: z.string().uuid(),
  peerName: z.string(),
  peerCandidateId: z.string().uuid().nullable(),
  peerCandidateNameMr: z.string().nullable(),
  lastMessageBody: z.string().nullable(),
  lastMessageAt: z.string().nullable(),
  unreadCount: z.number().int(),
});
export type ConversationSummary = z.infer<typeof ConversationSummarySchema>;

export const ChatMessageSchema = z.object({
  id: z.string().uuid(),
  conversationId: z.string().uuid(),
  senderId: z.string().uuid(),
  body: z.string(),
  messageType: MessageTypeSchema,
  readAt: z.string().nullable(),
  createdAt: z.string(),
});
export type ChatMessage = z.infer<typeof ChatMessageSchema>;

export const StartConversationRequestSchema = z.object({
  candidateId: z.string().uuid(),
});
export type StartConversationRequest = z.infer<typeof StartConversationRequestSchema>;

export const SendMessageRequestSchema = z.object({
  body: z.string().trim().min(1).max(2000),
});
export type SendMessageRequest = z.infer<typeof SendMessageRequestSchema>;
