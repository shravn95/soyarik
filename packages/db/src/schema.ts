import {
  bigint,
  boolean,
  date,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";

export const userRoleEnum = pgEnum("user_role", ["normal", "candidate", "admin"]);
export const accountStatusEnum = pgEnum("account_status", ["pending", "approved", "suspended"]);
export const langCodeEnum = pgEnum("lang_code", ["mr", "hi", "en"]);
export const candidateCategoryEnum = pgEnum("candidate_category", ["bride", "groom"]);
export const profileSourceEnum = pgEnum("profile_source", ["book", "self"]);
export const approvalStatusEnum = pgEnum("approval_status", ["pending", "approved", "rejected"]);
export const maritalStatusEnum = pgEnum("marital_status", [
  "never_married",
  "remarriage",
  "divorced",
  "widowed",
  "other",
]);
export const phoneLabelEnum = pgEnum("phone_label", ["candidate", "father", "maternal", "other"]);
export const claimStatusEnum = pgEnum("claim_status", ["pending", "approved", "rejected"]);
export const swipeActionEnum = pgEnum("swipe_action", ["like", "pass"]);
export const matchStatusEnum = pgEnum("match_status", ["active", "unmatched"]);
export const messageTypeEnum = pgEnum("message_type", ["text", "profile_share", "system"]);

/**
 * Users table synced from Clerk (Phone OTP auth).
 * Normal/parent accounts start as 'approved' immediately;
 * candidate profile creation & claiming go through manual admin approval.
 */
export const users = pgTable("users", {
  id: uuid("id").defaultRandom().primaryKey(),
  clerkUserId: text("clerk_user_id").notNull().unique(),
  fullName: text("full_name").notNull(),
  phone: text("phone").notNull().unique(),
  email: text("email").unique(),
  role: userRoleEnum("role").notNull().default("normal"),
  accountStatus: accountStatusEnum("account_status").notNull().default("approved"),
  preferredLang: langCodeEnum("preferred_lang").notNull().default("mr"),
  avatarUrl: text("avatar_url"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

/**
 * Melawa / Directory catalogs (e.g., Amravati 26-27, Shegaon, Pune).
 * A single candidate can appear in multiple catalogs with different Sr. Nos.
 */
export const catalogs = pgTable("catalogs", {
  id: uuid("id").defaultRandom().primaryKey(),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  nameMr: text("name_mr"),
  city: text("city"),
  year: text("year").notNull(),
  sourceFile: text("source_file"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

/**
 * Central candidate directory records (book-seeded + future self-submitted).
 * Keeps both normalized searchable values and original raw Marathi/English strings.
 * All missing/null fields stay strictly null (displayed as entered).
 */
export const candidateProfiles = pgTable("candidate_profiles", {
  id: uuid("id").defaultRandom().primaryKey(),
  source: profileSourceEnum("source").notNull().default("book"),
  ownerUserId: uuid("owner_user_id").references(() => users.id, { onDelete: "set null" }),

  category: candidateCategoryEnum("category").notNull(),
  approvalStatus: approvalStatusEnum("approval_status").notNull().default("pending"),
  isActive: boolean("is_active").notNull().default(true),
  // Directory Mode by default (matches physical book where contacts are visible)
  hideContactUntilMatch: boolean("hide_contact_until_match").notNull().default(false),

  // Searchable bilingual candidate identity (primary search target)
  nameMr: text("name_mr").notNull(),
  nameEn: text("name_en").notNull(),
  namePhonetic: text("name_phonetic").notNull(),

  dob: date("dob"),
  dobRaw: text("dob_raw"),
  birthYear: integer("birth_year"),

  // Normalized inches: 5.10 -> 70 (NOT float 5.1!)
  heightInches: integer("height_inches"),
  heightRaw: text("height_raw"),

  maritalStatus: maritalStatusEnum("marital_status").notNull().default("never_married"),
  hasDisability: boolean("has_disability").notNull().default(false),
  subCaste: text("sub_caste"),
  subCasteNormalized: text("sub_caste_normalized"),

  brothersRaw: text("brothers_raw"),
  sistersRaw: text("sisters_raw"),

  educationRaw: text("education_raw"),
  educationLevel: integer("education_level"),
  occupationRaw: text("occupation_raw"),
  workCity: text("work_city"),
  incomeRaw: text("income_raw"),
  incomeAnnualInr: bigint("income_annual_inr", { mode: "number" }),

  // Family details (secondary fallback search: father, mother, maternal family)
  fatherName: text("father_name"),
  fatherNameEn: text("father_name_en"),
  fatherNamePhonetic: text("father_name_phonetic"),
  motherName: text("mother_name"),
  motherNameEn: text("mother_name_en"),
  motherNamePhonetic: text("mother_name_phonetic"),
  fatherOccupation: text("father_occupation"),
  farmLand: text("farm_land"),
  address: text("address"),
  maternalFamily: text("maternal_family"),
  maternalFamilyEn: text("maternal_family_en"),
  maternalFamilyPhonetic: text("maternal_family_phonetic"),

  expectationsRaw: text("expectations_raw"),
  remarksRaw: text("remarks_raw"),

  // User-enriched profile details (added after claiming / self-registration)
  bio: text("bio"),
  extraDetails: jsonb("extra_details").$type<Record<string, unknown>>().notNull().default({}),
  rawImportData: jsonb("raw_import_data").$type<Record<string, unknown>>(),

  approvedBy: uuid("approved_by").references(() => users.id, { onDelete: "set null" }),
  approvedAt: timestamp("approved_at", { withTimezone: true }),
  rejectionReason: text("rejection_reason"),

  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

/**
 * Links a candidate to each melawa catalog they appear in, storing that catalog's Sr. No.
 */
export const catalogEntries = pgTable("catalog_entries", {
  id: uuid("id").defaultRandom().primaryKey(),
  catalogId: uuid("catalog_id")
    .notNull()
    .references(() => catalogs.id, { onDelete: "cascade" }),
  candidateId: uuid("candidate_id")
    .notNull()
    .references(() => candidateProfiles.id, { onDelete: "cascade" }),
  category: candidateCategoryEnum("category").notNull(),
  srNo: integer("sr_no"),
  pageNo: integer("page_no"),
  rawImportData: jsonb("raw_import_data").$type<Record<string, unknown>>(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const candidatePhones = pgTable("candidate_phones", {
  id: uuid("id").defaultRandom().primaryKey(),
  candidateId: uuid("candidate_id")
    .notNull()
    .references(() => candidateProfiles.id, { onDelete: "cascade" }),
  phone: text("phone").notNull(),
  phoneRaw: text("phone_raw"),
  label: phoneLabelEnum("label").notNull().default("other"),
  isPrimary: boolean("is_primary").notNull().default(false),
});

export const candidatePhotos = pgTable("candidate_photos", {
  id: uuid("id").defaultRandom().primaryKey(),
  candidateId: uuid("candidate_id")
    .notNull()
    .references(() => candidateProfiles.id, { onDelete: "cascade" }),
  storageKey: text("storage_key").notNull(),
  url: text("url").notNull(),
  isPrimary: boolean("is_primary").notNull().default(false),
  sortOrder: integer("sort_order").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/**
 * Persisted partner expectations per user (replaces localStorage once signed in).
 */
export const userPreferences = pgTable("user_preferences", {
  userId: uuid("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  targetCategory: candidateCategoryEnum("target_category").notNull().default("bride"),
  preferredCatalogSlugs: text("preferred_catalog_slugs").array().notNull().default([]),
  minBirthYear: integer("min_birth_year"),
  maxBirthYear: integer("max_birth_year"),
  minHeightInches: integer("min_height_inches"),
  maxHeightInches: integer("max_height_inches"),
  preferredSubCastes: text("preferred_sub_castes").array().notNull().default([]),
  preferredCities: text("preferred_cities").array().notNull().default([]),
  minEducationLevel: integer("min_education_level"),
  minIncomeAnnualInr: bigint("min_income_annual_inr", { mode: "number" }),
  acceptRemarriage: boolean("accept_remarriage").notNull().default(true),
  acceptDisability: boolean("accept_disability").notNull().default(true),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

/**
 * Swipes performed by a signed-in user on candidate profiles.
 */
export const swipes = pgTable("swipes", {
  id: uuid("id").defaultRandom().primaryKey(),
  actorUserId: uuid("actor_user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  candidateId: uuid("candidate_id")
    .notNull()
    .references(() => candidateProfiles.id, { onDelete: "cascade" }),
  action: swipeActionEnum("action").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

/**
 * Bookmarked profiles saved for family review (separate from like/pass swipes).
 */
export const shortlists = pgTable("shortlists", {
  id: uuid("id").defaultRandom().primaryKey(),
  actorUserId: uuid("actor_user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  candidateId: uuid("candidate_id")
    .notNull()
    .references(() => candidateProfiles.id, { onDelete: "cascade" }),
  familyNote: text("family_note"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

/**
 * Claim requests linking a signed-in user to an existing book-seeded profile.
 * Requires manual admin approval.
 */
export const profileClaims = pgTable("profile_claims", {
  id: uuid("id").defaultRandom().primaryKey(),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  candidateId: uuid("candidate_id")
    .notNull()
    .references(() => candidateProfiles.id, { onDelete: "cascade" }),
  claimNote: text("claim_note"),
  proofUrl: text("proof_url"),
  status: claimStatusEnum("status").notNull().default("pending"),
  reviewedBy: uuid("reviewed_by").references(() => users.id, { onDelete: "set null" }),
  reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
  adminNote: text("admin_note"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/**
 * Mutual matches between two signed-in users.
 */
export const matches = pgTable("matches", {
  id: uuid("id").defaultRandom().primaryKey(),
  userAId: uuid("user_a_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  userBId: uuid("user_b_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  candidateAId: uuid("candidate_a_id").references(() => candidateProfiles.id, {
    onDelete: "set null",
  }),
  candidateBId: uuid("candidate_b_id").references(() => candidateProfiles.id, {
    onDelete: "set null",
  }),
  status: matchStatusEnum("status").notNull().default("active"),
  matchedAt: timestamp("matched_at", { withTimezone: true }).notNull().defaultNow(),
});

/**
 * 1-on-1 conversations between two signed-in users.
 */
export const conversations = pgTable("conversations", {
  id: uuid("id").defaultRandom().primaryKey(),
  participantAId: uuid("participant_a_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  participantBId: uuid("participant_b_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  candidateContextId: uuid("candidate_context_id").references(() => candidateProfiles.id, {
    onDelete: "set null",
  }),
  lastMessageAt: timestamp("last_message_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const messages = pgTable("messages", {
  id: uuid("id").defaultRandom().primaryKey(),
  conversationId: uuid("conversation_id")
    .notNull()
    .references(() => conversations.id, { onDelete: "cascade" }),
  senderId: uuid("sender_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  body: text("body").notNull(),
  messageType: messageTypeEnum("message_type").notNull().default("text"),
  readAt: timestamp("read_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/**
 * Lightweight audit trail for manual admin approvals, rejections, and role changes.
 */
export const auditLogs = pgTable("audit_logs", {
  id: uuid("id").defaultRandom().primaryKey(),
  actorUserId: uuid("actor_user_id").references(() => users.id, { onDelete: "set null" }),
  action: text("action").notNull(),
  entityType: text("entity_type").notNull(),
  entityId: uuid("entity_id").notNull(),
  meta: jsonb("meta").$type<Record<string, unknown>>().notNull().default({}),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export type UserRow = typeof users.$inferSelect;
export type CatalogRow = typeof catalogs.$inferSelect;
export type CatalogEntryRow = typeof catalogEntries.$inferSelect;
export type CandidateProfileRow = typeof candidateProfiles.$inferSelect;
export type NewCandidateProfileRow = typeof candidateProfiles.$inferInsert;
export type CandidatePhoneRow = typeof candidatePhones.$inferSelect;
export type CandidatePhotoRow = typeof candidatePhotos.$inferSelect;
export type UserPreferencesRow = typeof userPreferences.$inferSelect;
export type SwipeRow = typeof swipes.$inferSelect;
export type ShortlistRow = typeof shortlists.$inferSelect;
export type ProfileClaimRow = typeof profileClaims.$inferSelect;
export type MatchRow = typeof matches.$inferSelect;
export type ConversationRow = typeof conversations.$inferSelect;
export type MessageRow = typeof messages.$inferSelect;
export type AuditLogRow = typeof auditLogs.$inferSelect;
