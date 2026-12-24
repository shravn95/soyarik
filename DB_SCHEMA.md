# Soyarik (`सोयरिक`) — Database Schema Design

> **Engine:** PostgreSQL 16+  
> **ORM:** Drizzle ORM (`packages/db`)  
> **Extensions:** `pg_trgm` (fuzzy/trigram search), `pgcrypto` (UUID generation)

---

## 1. Entity Overview

```mermaid
erDiagram
    users ||--o| candidate_profiles : "owns (when candidate)"
    users ||--o{ refresh_tokens : "has"
    users ||--o{ profile_claims : "submits"
    users ||--o| user_preferences : "configures"
    users ||--o{ swipes : "performs"
    users ||--o{ shortlists : "bookmarks"
    users ||--o{ conversations : "participates"

    catalogs ||--o{ catalog_entries : "contains"
    candidate_profiles ||--o{ catalog_entries : "listed in"
    candidate_profiles ||--o{ candidate_phones : "has contact numbers"
    candidate_profiles ||--o{ candidate_photos : "has photos"
    candidate_profiles ||--o{ profile_claims : "targeted by"
    candidate_profiles ||--o{ swipes : "receives"
    candidate_profiles ||--o{ shortlists : "saved in"

    conversations ||--o{ messages : "contains"
```

---

## 2. Enums

| Enum | Values | Notes |
|---|---|---|
| `user_role` | `'normal'`, `'candidate'`, `'admin'` | `normal` = parent/family; `candidate` = owns/edits a profile |
| `account_status` | `'pending'`, `'approved'`, `'suspended'` | Supports community gating if desired |
| `lang_code` | `'mr'`, `'hi'`, `'en'` | Default `'mr'` (configurable per user) |
| `candidate_category` | `'bride'`, `'groom'` | Mapped from `युवती` (`bride`) / `युवक` (`groom`) |
| `profile_source` | `'book'`, `'self'` | Distinguishes Excel-seeded vs user-submitted |
| `approval_status` | `'pending'`, `'approved'`, `'rejected'` | Book seeds start as `'approved'` |
| `marital_status` | `'never_married'`, `'remarriage'`, `'divorced'`, `'widowed'`, `'other'` | Parsed from `remarks` (`पुर्नविवाह`) |
| `phone_label` | `'candidate'`, `'father'`, `'maternal'`, `'other'` | Categorizes contacts for display & search |
| `claim_status` | `'pending'`, `'approved'`, `'rejected'` | Manual admin approval queue |
| `swipe_action` | `'like'`, `'pass'` | Shortlist is stored separately so users can like + shortlist |
| `match_status` | `'active'`, `'unmatched'` | Mutual like state |
| `message_type` | `'text'`, `'profile_share'`, `'system'` | Extensible chat payloads |

---

## 3. Tables by Build Phase

### Phase 1: Core Directory, Multi-Catalog & Seed Data

#### `catalogs`
Represents each melawa / matrimony directory book (e.g., **Amravati `26-27`**, future Shegaon, Pune).

| Column | Type | Constraints / Notes |
|---|---|---|
| `id` | `uuid` | PK, default `gen_random_uuid()` |
| `slug` | `text` | NOT NULL, UNIQUE (e.g., `'amravati-26-27'`) |
| `name` | `text` | NOT NULL (e.g., `'Amravati'`) |
| `name_mr` | `text` | NULLABLE (e.g., `'अमरावती'`) |
| `city` | `text` | NULLABLE |
| `year` | `text` | NOT NULL (e.g., `'26-27'`) |
| `source_file` | `text` | NULLABLE |
| `created_at` / `updated_at` | `timestamptz` | NOT NULL, default `now()` |

#### `catalog_entries`
Links a candidate to each melawa catalog they appear in, storing that catalog's `sr_no` and `page_no`. One candidate can appear across multiple catalogs with different serial numbers.

| Column | Type | Constraints / Notes |
|---|---|---|
| `id` | `uuid` | PK, default `gen_random_uuid()` |
| `catalog_id` | `uuid` | NOT NULL FK -> `catalogs.id` ON DELETE CASCADE |
| `candidate_id` | `uuid` | NOT NULL FK -> `candidate_profiles.id` ON DELETE CASCADE |
| `category` | `candidate_category` | NOT NULL (`bride` / `groom`) |
| `sr_no` | `integer` | NULLABLE (`अ.क्र.`). Unique per `(catalog_id, category, sr_no)` |
| `page_no` | `integer` | NULLABLE (`पृष्ठ क्र.`) |
| `raw_import_data` | `jsonb` | NULLABLE |
| `created_at` | `timestamptz` | NOT NULL, default `now()` |

#### `candidate_profiles`
The central directory record. Stores both normalized/parsed values (for fast SQL filtering & matching) and original raw Marathi/English strings (all missing/null fields stay strictly `NULL`).

| Column | Type | Constraints / Notes |
|---|---|---|
| `id` | `uuid` | PK, default `gen_random_uuid()` |
| `source` | `profile_source` | NOT NULL, default `'book'` |
| `owner_user_id` | `uuid` | NULLABLE FK -> `users.id` (UNIQUE where NOT NULL). `NULL` = unclaimed book profile |
| `category` | `candidate_category` | NOT NULL (`bride` / `groom`) |
| `approval_status` | `approval_status` | NOT NULL, default `'pending'` (book seed sets `'approved'`) |
| `is_active` | `boolean` | NOT NULL, default `true` |
| `hide_contact_until_match` | `boolean` | NOT NULL, default `false` (Directory Mode by default; future opt-in toggle) |
| **`name_mr`** | `text` | NOT NULL — Original name (`नांव`) |
| **`name_en`** | `text` | NOT NULL — Transliterated Latin name for search |
| **`name_phonetic`** | `text` | NOT NULL — Normalized Marathi-aware phonetic key |
| `dob` | `date` | NULLABLE — Parsed birth date |
| `dob_raw` | `text` | NULLABLE — Original `जन्म दिनांक` |
| `birth_year` | `integer` | NULLABLE — Parsed `जन्म वर्ष` |
| **`height_inches`** | `integer` | NULLABLE — Normalized inches (e.g., **`5.10` -> `70`**, NOT decimal `5.1`!) |
| `height_raw` | `text` | NULLABLE — Original `उंची` |
| `marital_status` | `marital_status` | NOT NULL, default `'never_married'` |
| `has_disability` | `boolean` | NOT NULL, default `false` (parsed from `अपंगत्व` in remarks) |
| `sub_caste` | `text` | NULLABLE — Original `शाखा` (e.g., `फुलमाळी`, `गासेमाळी`) |
| `sub_caste_normalized` | `text` | NULLABLE — Canonicalized key for filtering/matching |
| `brothers_raw` | `text` | NULLABLE — `भाऊ` |
| `sisters_raw` | `text` | NULLABLE — `बहिण` |
| `education_raw` | `text` | NULLABLE — `शिक्षण` |
| `education_level` | `integer` | NULLABLE — Coarse rank (e.g., 1=12th/ITI, 2=Diploma, 3=Graduate, 4=PG, 5=PhD/Doctor/CA) |
| `occupation_raw` | `text` | NULLABLE — `व्यवसाय / नोकरी` |
| `work_city` | `text` | NULLABLE — Extracted canonical city (e.g., `Pune`, `Mumbai`, `Nagpur`, `Amravati`) |
| `income_raw` | `text` | NULLABLE — Original free text (`रू. 13 लक्ष वार्षिक`, `रू. 40,000/- दरमहा`) |
| `income_annual_inr` | `bigint` | NULLABLE — Parsed annualized INR for range filtering |
| `father_name` / `father_name_en` / `father_name_phonetic` | `text` | NULLABLE — `वडीलांचे नांव` + secondary search keys |
| `mother_name` / `mother_name_en` / `mother_name_phonetic` | `text` | NULLABLE — `आईचे नांव` + secondary search keys |
| `father_occupation` | `text` | NULLABLE — `वडीलांचा व्यवसाय` |
| `farm_land` | `text` | NULLABLE — `शेती` |
| `address` | `text` | NULLABLE — `पत्ता` |
| `maternal_family` / `maternal_family_en` / `maternal_family_phonetic` | `text` | NULLABLE — `मामकुळ` + secondary search keys |
| `expectations_raw` | `text` | NULLABLE — `अपेक्षा` |
| `remarks_raw` | `text` | NULLABLE — `विशेष नोंद` |
| `bio` | `text` | NULLABLE — User-added rich bio after claiming/creation |
| `extra_details` | `jsonb` | NOT NULL, default `'{}'` — Extensible fields (hobbies, horoscope/gotra, lifestyle, etc.) |
| `raw_import_data` | `jsonb` | NULLABLE — Exact snapshot of original Excel row (audit & re-parsing safety) |
| `approved_by` | `uuid` | NULLABLE FK -> `users.id` |
| `approved_at` | `timestamptz` | NULLABLE |
| `rejection_reason` | `text` | NULLABLE |
| `created_at` | `timestamptz` | NOT NULL, default `now()` |
| `updated_at` | `timestamptz` | NOT NULL, default `now()` |

> **Important Data Parsing Note (`height_inches`):**  
> In Indian matrimony books, `5.10` means **5 ft 10 in (70 inches)** — not `5.1 ft`. `5.3` means **5 ft 3 in (63 inches)**. Storing `height_inches` as an integer prevents broken range queries (e.g., `5.10 < 5.3` as a float!).

#### `candidate_phones`
Separates multi-number strings (`मोबाईल क्र.` + `मामकुळ मोबाईल`) into normalized searchable rows.

| Column | Type | Constraints / Notes |
|---|---|---|
| `id` | `uuid` | PK, default `gen_random_uuid()` |
| `candidate_id` | `uuid` | NOT NULL FK -> `candidate_profiles.id` ON DELETE CASCADE |
| `phone` | `text` | NOT NULL — Normalized digits (10-digit when Indian mobile) |
| `phone_raw` | `text` | NULLABLE — Original formatted string |
| `label` | `phone_label` | NOT NULL, default `'other'` |
| `is_primary` | `boolean` | NOT NULL, default `false` |

#### `candidate_photos`
Supports multiple ordered photos per candidate (populated as candidates claim/edit profiles).

| Column | Type | Constraints / Notes |
|---|---|---|
| `id` | `uuid` | PK, default `gen_random_uuid()` |
| `candidate_id` | `uuid` | NOT NULL FK -> `candidate_profiles.id` ON DELETE CASCADE |
| `storage_key` | `text` | NOT NULL (local path or R2 object key) |
| `url` | `text` | NOT NULL |
| `is_primary` | `boolean` | NOT NULL, default `false` |
| `sort_order` | `integer` | NOT NULL, default `0` |
| `created_at` | `timestamptz` | NOT NULL, default `now()` |

---

### Phase 4: Expectations & Matchmaking

#### `user_preferences`
| Column | Type | Constraints / Notes |
|---|---|---|
| `user_id` | `uuid` | PK, FK -> `users.id` ON DELETE CASCADE |
| `target_category` | `candidate_category` | NOT NULL (`bride` or `groom`) |
| `min_birth_year` | `integer` | NULLABLE |
| `max_birth_year` | `integer` | NULLABLE |
| `min_height_inches` | `integer` | NULLABLE |
| `max_height_inches` | `integer` | NULLABLE |
| `preferred_sub_castes` | `text[]` | NOT NULL, default `'{}'` |
| `preferred_cities` | `text[]` | NOT NULL, default `'{}'` |
| `min_education_level` | `integer` | NULLABLE |
| `min_income_annual_inr` | `bigint` | NULLABLE |
| `accept_remarriage` | `boolean` | NOT NULL, default `true` |
| `updated_at` | `timestamptz` | NOT NULL, default `now()` |

---

### Phase 5: Swipe Deck & Family Shortlist

#### `swipes`
| Column | Type | Constraints / Notes |
|---|---|---|
| `id` | `uuid` | PK, default `gen_random_uuid()` |
| `actor_user_id` | `uuid` | NOT NULL FK -> `users.id` ON DELETE CASCADE |
| `candidate_id` | `uuid` | NOT NULL FK -> `candidate_profiles.id` ON DELETE CASCADE |
| `action` | `swipe_action` | NOT NULL (`like` / `pass`) |
| `created_at` | `timestamptz` | NOT NULL, default `now()` |
| `updated_at` | `timestamptz` | NOT NULL, default `now()` |

Unique constraint: `(actor_user_id, candidate_id)`. Supports clean undo (delete latest row) and action toggling.

#### `shortlists`
Separate from `swipes` so a family/user can bookmark a candidate **and** still like/pass independently, with optional review notes.

| Column | Type | Constraints / Notes |
|---|---|---|
| `actor_user_id` | `uuid` | PK (composite), FK -> `users.id` ON DELETE CASCADE |
| `candidate_id` | `uuid` | PK (composite), FK -> `candidate_profiles.id` ON DELETE CASCADE |
| `family_note` | `text` | NULLABLE |
| `created_at` | `timestamptz` | NOT NULL, default `now()` |

---

### Phase 6: Auth, Claiming, Admin Approval, Matches & Chat

#### `users`
| Column | Type | Constraints / Notes |
|---|---|---|
| `id` | `uuid` | PK, default `gen_random_uuid()` |
| `full_name` | `text` | NOT NULL |
| `phone` | `text` | NOT NULL, UNIQUE (normalized 10-digit) |
| `email` | `text` | NULLABLE, UNIQUE |
| `password_hash` | `text` | NOT NULL (Argon2/bcrypt) |
| `role` | `user_role` | NOT NULL, default `'normal'` |
| `account_status` | `account_status` | NOT NULL, default `'pending'` |
| `preferred_lang` | `lang_code` | NOT NULL, default `'mr'` |
| `avatar_url` | `text` | NULLABLE |
| `created_at` | `timestamptz` | NOT NULL, default `now()` |
| `updated_at` | `timestamptz` | NOT NULL, default `now()` |

#### `refresh_tokens`
| Column | Type | Constraints / Notes |
|---|---|---|
| `id` | `uuid` | PK, default `gen_random_uuid()` |
| `user_id` | `uuid` | NOT NULL FK -> `users.id` ON DELETE CASCADE |
| `token_hash` | `text` | NOT NULL, UNIQUE |
| `device_info` | `text` | NULLABLE |
| `expires_at` | `timestamptz` | NOT NULL |
| `revoked_at` | `timestamptz` | NULLABLE |
| `created_at` | `timestamptz` | NOT NULL, default `now()` |

#### `profile_claims`
Tracks requests from a logged-in user to claim an existing book-seeded profile (manual admin approval).

| Column | Type | Constraints / Notes |
|---|---|---|
| `id` | `uuid` | PK, default `gen_random_uuid()` |
| `user_id` | `uuid` | NOT NULL FK -> `users.id` ON DELETE CASCADE |
| `candidate_id` | `uuid` | NOT NULL FK -> `candidate_profiles.id` ON DELETE CASCADE |
| `claim_note` | `text` | NULLABLE |
| `proof_url` | `text` | NULLABLE (optional ID/community proof image stored in R2/local) |
| `status` | `claim_status` | NOT NULL, default `'pending'` |
| `reviewed_by` | `uuid` | NULLABLE FK -> `users.id` |
| `reviewed_at` | `timestamptz` | NULLABLE |
| `admin_note` | `text` | NULLABLE |
| `created_at` | `timestamptz` | NOT NULL, default `now()` |

Partial unique index: `(user_id, candidate_id) WHERE status = 'pending'` (prevents duplicate open claim spam).

#### `matches`
| Column | Type | Constraints / Notes |
|---|---|---|
| `id` | `uuid` | PK, default `gen_random_uuid()` |
| `user_a_id` | `uuid` | NOT NULL FK -> `users.id` (always `user_a_id < user_b_id`) |
| `user_b_id` | `uuid` | NOT NULL FK -> `users.id` |
| `candidate_a_id` | `uuid` | NULLABLE FK -> `candidate_profiles.id` |
| `candidate_b_id` | `uuid` | NULLABLE FK -> `candidate_profiles.id` |
| `status` | `match_status` | NOT NULL, default `'active'` |
| `matched_at` | `timestamptz` | NOT NULL, default `now()` |

Unique constraint: `(user_a_id, user_b_id)`.

#### `conversations`
| Column | Type | Constraints / Notes |
|---|---|---|
| `id` | `uuid` | PK, default `gen_random_uuid()` |
| `participant_a_id` | `uuid` | NOT NULL FK -> `users.id` (`participant_a_id < participant_b_id`) |
| `participant_b_id` | `uuid` | NOT NULL FK -> `users.id` |
| `candidate_context_id` | `uuid` | NULLABLE FK -> `candidate_profiles.id` |
| `last_message_at` | `timestamptz` | NULLABLE |
| `created_at` | `timestamptz` | NOT NULL, default `now()` |

Unique constraint: `(participant_a_id, participant_b_id)`.

#### `messages`
| Column | Type | Constraints / Notes |
|---|---|---|
| `id` | `uuid` | PK, default `gen_random_uuid()` |
| `conversation_id` | `uuid` | NOT NULL FK -> `conversations.id` ON DELETE CASCADE |
| `sender_id` | `uuid` | NOT NULL FK -> `users.id` |
| `body` | `text` | NOT NULL |
| `message_type` | `message_type` | NOT NULL, default `'text'` |
| `read_at` | `timestamptz` | NULLABLE |
| `created_at` | `timestamptz` | NOT NULL, default `now()` |

#### `audit_logs`
Lightweight audit trail for admin approvals, rejections, role changes, and manual edits.

| Column | Type | Constraints / Notes |
|---|---|---|
| `id` | `uuid` | PK, default `gen_random_uuid()` |
| `actor_user_id` | `uuid` | NULLABLE FK -> `users.id` |
| `action` | `text` | NOT NULL (e.g., `'claim.approved'`, `'profile.rejected'`) |
| `entity_type` | `text` | NOT NULL |
| `entity_id` | `uuid` | NOT NULL |
| `meta` | `jsonb` | NOT NULL, default `'{}'` |
| `created_at` | `timestamptz` | NOT NULL, default `now()` |

---

## 4. Key Indexes & Constraints

```sql
CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- Book serial number uniqueness per gender category
CREATE UNIQUE INDEX idx_candidates_category_sr_no
  ON candidate_profiles (category, sr_no)
  WHERE sr_no IS NOT NULL;

-- One claimed/owned profile per user account
CREATE UNIQUE INDEX idx_candidates_owner_user
  ON candidate_profiles (owner_user_id)
  WHERE owner_user_id IS NOT NULL;

-- Fast trigram fuzzy search for bilingual & phonetic names
CREATE INDEX idx_candidates_name_mr_trgm
  ON candidate_profiles USING gin (name_mr gin_trgm_ops);
CREATE INDEX idx_candidates_name_en_trgm
  ON candidate_profiles USING gin (name_en gin_trgm_ops);
CREATE INDEX idx_candidates_name_phonetic_trgm
  ON candidate_profiles USING gin (name_phonetic gin_trgm_ops);

-- Fast partial/full phone number lookup
CREATE INDEX idx_candidate_phones_trgm
  ON candidate_phones USING gin (phone gin_trgm_ops);
CREATE INDEX idx_candidate_phones_exact
  ON candidate_phones (phone);

-- Matchmaking & deck filtering
CREATE INDEX idx_candidates_filter
  ON candidate_profiles (approval_status, is_active, category, birth_year, height_inches);
CREATE INDEX idx_candidates_sub_caste
  ON candidate_profiles (sub_caste_normalized);
CREATE INDEX idx_candidates_city
  ON candidate_profiles (work_city);

-- Chat pagination
CREATE INDEX idx_messages_conversation_created
  ON messages (conversation_id, created_at DESC);
```

---

## 5. Note on Incremental Migrations

Even though the full schema is designed here for consistency, **Phase 1 will only migrate what's needed for seeding & directory lookup** (`candidate_profiles`, `candidate_phones`, `candidate_photos`, plus `users` FK nullable stub if preferred, or add `users` cleanly in Phase 1/6). We'll confirm the exact Phase 1 migration scope right before coding.
