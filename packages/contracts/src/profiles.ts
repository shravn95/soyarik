import { z } from "zod";
import { CandidateDetailSchema } from "./candidates";
import {
  ApprovalStatusSchema,
  CandidateCategorySchema,
  MaritalStatusSchema,
  PhoneLabelSchema,
} from "./enums";

export const ProfilePhoneInputSchema = z.object({
  phone: z.string().trim().min(7).max(20),
  label: PhoneLabelSchema.default("candidate"),
  isPrimary: z.boolean().default(false),
});
export type ProfilePhoneInput = z.infer<typeof ProfilePhoneInputSchema>;

const OptionalShortText = z.string().trim().max(200).nullable().optional();
const OptionalLongText = z.string().trim().max(2000).nullable().optional();

export const CreateCandidateProfileSchema = z.object({
  category: CandidateCategorySchema,
  nameMr: z.string().trim().min(2).max(160),
  dobRaw: OptionalShortText,
  birthYear: z.number().int().min(1950).max(2015).nullable().optional(),
  heightRaw: OptionalShortText,
  maritalStatus: MaritalStatusSchema.default("never_married"),
  hasDisability: z.boolean().default(false),
  subCaste: OptionalShortText,
  brothersRaw: OptionalShortText,
  sistersRaw: OptionalShortText,
  educationRaw: OptionalLongText,
  occupationRaw: OptionalLongText,
  incomeRaw: OptionalShortText,
  fatherName: OptionalShortText,
  motherName: OptionalShortText,
  fatherOccupation: OptionalShortText,
  farmLand: OptionalShortText,
  address: OptionalLongText,
  maternalFamily: OptionalLongText,
  expectationsRaw: OptionalLongText,
  remarksRaw: OptionalLongText,
  bio: OptionalLongText,
  hideContactUntilMatch: z.boolean().default(false),
  phones: z.array(ProfilePhoneInputSchema).max(6).optional(),
});
export type CreateCandidateProfile = z.infer<typeof CreateCandidateProfileSchema>;

export const UpdateCandidateProfileSchema = CreateCandidateProfileSchema.partial();
export type UpdateCandidateProfile = z.infer<typeof UpdateCandidateProfileSchema>;

export const OwnedCandidateProfileSchema = CandidateDetailSchema.extend({
  approvalStatus: ApprovalStatusSchema,
  rejectionReason: z.string().nullable(),
  hideContactUntilMatch: z.boolean(),
});
export type OwnedCandidateProfile = z.infer<typeof OwnedCandidateProfileSchema>;

export const UploadProfilePhotoSchema = z.object({
  dataUrl: z.string().min(30).max(7_500_000),
});
export type UploadProfilePhoto = z.infer<typeof UploadProfilePhotoSchema>;

export const AdminProfileSummarySchema = z.object({
  id: z.string().uuid(),
  ownerUserId: z.string().uuid().nullable(),
  ownerName: z.string().nullable(),
  ownerPhone: z.string().nullable(),
  category: CandidateCategorySchema,
  nameMr: z.string(),
  birthYear: z.number().int().nullable(),
  workCity: z.string().nullable(),
  educationRaw: z.string().nullable(),
  approvalStatus: ApprovalStatusSchema,
  rejectionReason: z.string().nullable(),
  createdAt: z.string(),
});
export type AdminProfileSummary = z.infer<typeof AdminProfileSummarySchema>;

export const ReviewProfileRequestSchema = z.object({
  decision: z.enum(["approved", "rejected"]),
  reason: z.string().trim().max(500).optional(),
});
export type ReviewProfileRequest = z.infer<typeof ReviewProfileRequestSchema>;
