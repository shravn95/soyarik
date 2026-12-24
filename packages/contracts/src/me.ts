import { z } from "zod";
import { SwipeActionSchema } from "./enums";
import { PartnerPreferencesSchema } from "./preferences";

export const SwipeRecordSchema = z.object({
  candidateId: z.string().uuid(),
  action: SwipeActionSchema,
  at: z.number(),
});
export type SwipeRecord = z.infer<typeof SwipeRecordSchema>;

export const UpsertSwipeRequestSchema = z.object({
  candidateId: z.string().uuid(),
  action: SwipeActionSchema,
});
export type UpsertSwipeRequest = z.infer<typeof UpsertSwipeRequestSchema>;

export const ShortlistRecordSchema = z.object({
  candidateId: z.string().uuid(),
  note: z.string(),
  at: z.number(),
});
export type ShortlistRecord = z.infer<typeof ShortlistRecordSchema>;

export const UpdateShortlistNoteSchema = z.object({
  note: z.string().max(1000),
});
export type UpdateShortlistNote = z.infer<typeof UpdateShortlistNoteSchema>;

export const MeMatchStateSchema = z.object({
  preferences: PartnerPreferencesSchema.nullable(),
  swipes: z.array(SwipeRecordSchema),
  shortlists: z.record(ShortlistRecordSchema),
});
export type MeMatchState = z.infer<typeof MeMatchStateSchema>;
