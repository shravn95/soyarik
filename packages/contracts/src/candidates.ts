import { z } from "zod";
import {
  CandidateCategorySchema,
  MaritalStatusSchema,
  PhoneLabelSchema,
  ProfileSourceSchema,
} from "./enums";

export const CandidateSearchSortSchema = z.enum([
  "relevance",
  "sr_no",
  "birth_year_desc",
  "birth_year_asc",
  "height_desc",
  "income_desc",
]);
export type CandidateSearchSort = z.infer<typeof CandidateSearchSortSchema>;

export const CandidateSearchQuerySchema = z.object({
  q: z.string().trim().max(120).optional(),
  catalogId: z.string().uuid().optional(),
  catalogSlug: z.string().trim().min(1).max(100).optional(),
  category: CandidateCategorySchema.optional(),
  subCaste: z.string().trim().min(1).max(100).optional(),
  workCity: z.string().trim().min(1).max(100).optional(),
  birthYearMin: z.coerce.number().int().min(1950).max(2015).optional(),
  birthYearMax: z.coerce.number().int().min(1950).max(2015).optional(),
  heightMinInches: z.coerce.number().int().min(36).max(90).optional(),
  heightMaxInches: z.coerce.number().int().min(36).max(90).optional(),
  educationLevelMin: z.coerce.number().int().min(1).max(5).optional(),
  incomeMinAnnualInr: z.coerce.number().int().min(0).optional(),
  maritalStatus: MaritalStatusSchema.optional(),
  hasDisability: z
    .enum(["true", "false"])
    .transform((v) => v === "true")
    .optional(),
  sort: CandidateSearchSortSchema.optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
  offset: z.coerce.number().int().min(0).default(0),
  familyLimit: z.coerce.number().int().min(0).max(30).default(10),
});
export type CandidateSearchQuery = z.infer<typeof CandidateSearchQuerySchema>;

export const CatalogMentionSchema = z.object({
  catalogId: z.string().uuid(),
  slug: z.string(),
  name: z.string(),
  nameMr: z.string().nullable(),
  year: z.string(),
  category: CandidateCategorySchema,
  srNo: z.number().int().nullable(),
  pageNo: z.number().int().nullable(),
});
export type CatalogMention = z.infer<typeof CatalogMentionSchema>;

export const CandidatePhoneSchema = z.object({
  id: z.string().uuid(),
  phone: z.string(),
  phoneRaw: z.string().nullable(),
  label: PhoneLabelSchema,
  isPrimary: z.boolean(),
});
export type CandidatePhone = z.infer<typeof CandidatePhoneSchema>;

export const CandidatePhotoSchema = z.object({
  id: z.string().uuid(),
  url: z.string(),
  isPrimary: z.boolean(),
  sortOrder: z.number().int(),
});
export type CandidatePhoto = z.infer<typeof CandidatePhotoSchema>;

export const SearchMatchTypeSchema = z.enum(["browse", "sr_no", "name"]);
export type SearchMatchType = z.infer<typeof SearchMatchTypeSchema>;

export const FamilyMatchFieldSchema = z.enum(["father", "mother", "maternal_family"]);
export type FamilyMatchField = z.infer<typeof FamilyMatchFieldSchema>;

export const CandidateSummarySchema = z.object({
  id: z.string().uuid(),
  source: ProfileSourceSchema,
  isClaimed: z.boolean(),
  category: CandidateCategorySchema,
  nameMr: z.string(),
  nameEn: z.string(),
  dobRaw: z.string().nullable(),
  birthYear: z.number().int().nullable(),
  heightRaw: z.string().nullable(),
  heightInches: z.number().int().nullable(),
  maritalStatus: MaritalStatusSchema,
  hasDisability: z.boolean(),
  subCaste: z.string().nullable(),
  educationRaw: z.string().nullable(),
  educationLevel: z.number().int().nullable(),
  occupationRaw: z.string().nullable(),
  workCity: z.string().nullable(),
  incomeRaw: z.string().nullable(),
  incomeAnnualInr: z.number().nullable(),
  primaryPhone: z.string().nullable(),
  contactHidden: z.boolean().optional(),
  primaryPhotoUrl: z.string().nullable(),
  catalogs: z.array(CatalogMentionSchema),
  matchScore: z.number().nullable(),
});
export type CandidateSummary = z.infer<typeof CandidateSummarySchema>;

export const FamilyMatchSchema = CandidateSummarySchema.extend({
  matchedField: FamilyMatchFieldSchema,
  matchedValue: z.string().nullable(),
  fatherName: z.string().nullable(),
  motherName: z.string().nullable(),
  maternalFamily: z.string().nullable(),
});
export type FamilyMatch = z.infer<typeof FamilyMatchSchema>;

export const CandidateSearchResponseSchema = z.object({
  query: z.string().nullable(),
  matchType: SearchMatchTypeSchema,
  total: z.number().int(),
  limit: z.number().int(),
  offset: z.number().int(),
  candidates: z.array(CandidateSummarySchema),
  familyTotal: z.number().int(),
  familyMatches: z.array(FamilyMatchSchema),
  tookMs: z.number(),
});
export type CandidateSearchResponse = z.infer<typeof CandidateSearchResponseSchema>;

export const CandidateDetailSchema = z.object({
  id: z.string().uuid(),
  source: ProfileSourceSchema,
  isClaimed: z.boolean(),
  category: CandidateCategorySchema,
  nameMr: z.string(),
  nameEn: z.string(),
  dob: z.string().nullable(),
  dobRaw: z.string().nullable(),
  birthYear: z.number().int().nullable(),
  heightRaw: z.string().nullable(),
  heightInches: z.number().int().nullable(),
  maritalStatus: MaritalStatusSchema,
  hasDisability: z.boolean(),
  subCaste: z.string().nullable(),
  brothersRaw: z.string().nullable(),
  sistersRaw: z.string().nullable(),
  educationRaw: z.string().nullable(),
  educationLevel: z.number().int().nullable(),
  occupationRaw: z.string().nullable(),
  workCity: z.string().nullable(),
  incomeRaw: z.string().nullable(),
  incomeAnnualInr: z.number().nullable(),
  fatherName: z.string().nullable(),
  motherName: z.string().nullable(),
  fatherOccupation: z.string().nullable(),
  farmLand: z.string().nullable(),
  address: z.string().nullable(),
  maternalFamily: z.string().nullable(),
  expectationsRaw: z.string().nullable(),
  remarksRaw: z.string().nullable(),
  bio: z.string().nullable(),
  extraDetails: z.record(z.unknown()),
  catalogs: z.array(CatalogMentionSchema),
  phones: z.array(CandidatePhoneSchema),
  contactHidden: z.boolean().optional(),
  photos: z.array(CandidatePhotoSchema),
});
export type CandidateDetail = z.infer<typeof CandidateDetailSchema>;

export const CandidateMetaSchema = z.object({
  total: z.number().int(),
  brides: z.number().int(),
  grooms: z.number().int(),
  catalogs: z.array(
    z.object({
      id: z.string().uuid(),
      slug: z.string(),
      name: z.string(),
      nameMr: z.string().nullable(),
      city: z.string().nullable(),
      year: z.string(),
      candidateCount: z.number().int(),
    })
  ),
  subCastes: z.array(z.object({ value: z.string(), count: z.number().int() })),
  workCities: z.array(z.object({ value: z.string(), count: z.number().int() })),
  birthYearRange: z.object({
    min: z.number().int().nullable(),
    max: z.number().int().nullable(),
  }),
  heightInchesRange: z.object({
    min: z.number().int().nullable(),
    max: z.number().int().nullable(),
  }),
});
export type CandidateMeta = z.infer<typeof CandidateMetaSchema>;
