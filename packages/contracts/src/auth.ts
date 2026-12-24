import { z } from "zod";
import {
  AccountStatusSchema,
  ApprovalStatusSchema,
  ClaimStatusSchema,
  LangCodeSchema,
  UserRoleSchema,
} from "./enums";

export const CurrentUserSchema = z.object({
  id: z.string().uuid(),
  clerkUserId: z.string(),
  fullName: z.string(),
  phone: z.string(),
  email: z.string().nullable(),
  role: UserRoleSchema,
  accountStatus: AccountStatusSchema,
  preferredLang: LangCodeSchema,
  avatarUrl: z.string().nullable(),
  ownedCandidateId: z.string().uuid().nullable(),
  ownedCandidateStatus: ApprovalStatusSchema.nullable(),
});
export type CurrentUser = z.infer<typeof CurrentUserSchema>;

export const SyncUserProfileSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  phone: z.string().trim().min(10).max(20).optional(),
  preferredLang: LangCodeSchema.optional(),
});
export type SyncUserProfile = z.infer<typeof SyncUserProfileSchema>;

export const CreateClaimRequestSchema = z.object({
  candidateId: z.string().uuid(),
  claimNote: z.string().trim().max(500).optional(),
});
export type CreateClaimRequest = z.infer<typeof CreateClaimRequestSchema>;

export const ReviewClaimRequestSchema = z.object({
  decision: z.enum(["approved", "rejected"]),
  adminNote: z.string().trim().max(500).optional(),
});
export type ReviewClaimRequest = z.infer<typeof ReviewClaimRequestSchema>;

export const ClaimSummarySchema = z.object({
  id: z.string().uuid(),
  userId: z.string().uuid(),
  candidateId: z.string().uuid(),
  claimNote: z.string().nullable(),
  status: ClaimStatusSchema,
  adminNote: z.string().nullable(),
  reviewedAt: z.string().nullable(),
  createdAt: z.string(),
  requesterName: z.string().optional(),
  requesterPhone: z.string().optional(),
  candidateNameMr: z.string().optional(),
});
export type ClaimSummary = z.infer<typeof ClaimSummarySchema>;
