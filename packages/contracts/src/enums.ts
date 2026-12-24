import { z } from "zod";

export const UserRoleSchema = z.enum(["normal", "candidate", "admin"]);
export type UserRole = z.infer<typeof UserRoleSchema>;

export const AccountStatusSchema = z.enum(["pending", "approved", "suspended"]);
export type AccountStatus = z.infer<typeof AccountStatusSchema>;

export const LangCodeSchema = z.enum(["mr", "hi", "en"]);
export type LangCode = z.infer<typeof LangCodeSchema>;

export const CandidateCategorySchema = z.enum(["bride", "groom"]);
export type CandidateCategory = z.infer<typeof CandidateCategorySchema>;

export const ProfileSourceSchema = z.enum(["book", "self"]);
export type ProfileSource = z.infer<typeof ProfileSourceSchema>;

export const ApprovalStatusSchema = z.enum(["pending", "approved", "rejected"]);
export type ApprovalStatus = z.infer<typeof ApprovalStatusSchema>;

export const MaritalStatusSchema = z.enum([
  "never_married",
  "remarriage",
  "divorced",
  "widowed",
  "other",
]);
export type MaritalStatus = z.infer<typeof MaritalStatusSchema>;

export const PhoneLabelSchema = z.enum(["candidate", "father", "maternal", "other"]);
export type PhoneLabel = z.infer<typeof PhoneLabelSchema>;

export const ClaimStatusSchema = z.enum(["pending", "approved", "rejected"]);
export type ClaimStatus = z.infer<typeof ClaimStatusSchema>;

export const SwipeActionSchema = z.enum(["like", "pass"]);
export type SwipeAction = z.infer<typeof SwipeActionSchema>;

export const MatchStatusSchema = z.enum(["active", "unmatched"]);
export type MatchStatus = z.infer<typeof MatchStatusSchema>;

export const MessageTypeSchema = z.enum(["text", "profile_share", "system"]);
export type MessageType = z.infer<typeof MessageTypeSchema>;
