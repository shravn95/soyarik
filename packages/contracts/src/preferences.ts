import { z } from "zod";
import { CandidateSummarySchema } from "./candidates";
import { CandidateCategorySchema } from "./enums";

export const PartnerPreferencesSchema = z.object({
  targetCategory: CandidateCategorySchema,
  preferredCatalogSlugs: z.array(z.string()).default([]),
  minBirthYear: z.number().int().min(1950).max(2015).nullable().default(null),
  maxBirthYear: z.number().int().min(1950).max(2015).nullable().default(null),
  minHeightInches: z.number().int().min(36).max(90).nullable().default(null),
  maxHeightInches: z.number().int().min(36).max(90).nullable().default(null),
  preferredSubCastes: z.array(z.string()).default([]),
  preferredCities: z.array(z.string()).default([]),
  minEducationLevel: z.number().int().min(1).max(5).nullable().default(null),
  minIncomeAnnualInr: z.number().int().min(0).nullable().default(null),
  acceptRemarriage: z.boolean().default(true),
  // Optional: only include profiles with no disability remark when false
  acceptDisability: z.boolean().default(true),
});
export type PartnerPreferences = z.infer<typeof PartnerPreferencesSchema>;

export const MatchCriterionKeySchema = z.enum([
  "birthYear",
  "height",
  "workCity",
  "subCaste",
  "education",
  "income",
  "maritalStatus",
]);
export type MatchCriterionKey = z.infer<typeof MatchCriterionKeySchema>;

export const CandidateMatchScoreSchema = z.object({
  score: z.number().int().min(0).max(100),
  matchedCriteria: z.array(MatchCriterionKeySchema),
  partialCriteria: z.array(MatchCriterionKeySchema),
  missedCriteria: z.array(MatchCriterionKeySchema),
  unknownCriteria: z.array(MatchCriterionKeySchema),
  evaluatedCount: z.number().int().min(0),
  activeCount: z.number().int().min(0),
});
export type CandidateMatchScore = z.infer<typeof CandidateMatchScoreSchema>;

export const DeckRequestSchema = z.object({
  preferences: PartnerPreferencesSchema,
  excludeIds: z.array(z.string().uuid()).max(2000).default([]),
  limit: z.number().int().min(1).max(100).default(30),
});
export type DeckRequest = z.infer<typeof DeckRequestSchema>;

export const DeckItemSchema = z.object({
  candidate: CandidateSummarySchema,
  compatibility: CandidateMatchScoreSchema,
});
export type DeckItem = z.infer<typeof DeckItemSchema>;

export const DeckResponseSchema = z.object({
  items: z.array(DeckItemSchema),
  totalEligible: z.number().int(),
  remainingCount: z.number().int(),
  tookMs: z.number(),
});
export type DeckResponse = z.infer<typeof DeckResponseSchema>;
