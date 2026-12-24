CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- Multi-catalog serial number & membership uniqueness
DROP INDEX IF EXISTS idx_candidates_category_sr_no;

CREATE UNIQUE INDEX IF NOT EXISTS idx_catalog_entries_catalog_category_sr
  ON catalog_entries (catalog_id, category, sr_no)
  WHERE sr_no IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_catalog_entries_catalog_candidate
  ON catalog_entries (catalog_id, candidate_id);

CREATE INDEX IF NOT EXISTS idx_catalog_entries_sr_no
  ON catalog_entries (sr_no);

CREATE INDEX IF NOT EXISTS idx_catalog_entries_candidate
  ON catalog_entries (candidate_id);

-- One claimed/owned profile per user account
CREATE UNIQUE INDEX IF NOT EXISTS idx_candidates_owner_user
  ON candidate_profiles (owner_user_id)
  WHERE owner_user_id IS NOT NULL;

-- Primary search: trigram fuzzy indexes on candidate name (Marathi, English, phonetic)
CREATE INDEX IF NOT EXISTS idx_candidates_name_mr_trgm
  ON candidate_profiles USING gin (name_mr gin_trgm_ops);

CREATE INDEX IF NOT EXISTS idx_candidates_name_en_trgm
  ON candidate_profiles USING gin (name_en gin_trgm_ops);

CREATE INDEX IF NOT EXISTS idx_candidates_name_phonetic_trgm
  ON candidate_profiles USING gin (name_phonetic gin_trgm_ops);

-- Secondary family search: father, mother, maternal family (मामकुळ)
CREATE INDEX IF NOT EXISTS idx_candidates_father_name_trgm
  ON candidate_profiles USING gin (father_name gin_trgm_ops);

CREATE INDEX IF NOT EXISTS idx_candidates_father_phonetic_trgm
  ON candidate_profiles USING gin (father_name_phonetic gin_trgm_ops);

CREATE INDEX IF NOT EXISTS idx_candidates_mother_name_trgm
  ON candidate_profiles USING gin (mother_name gin_trgm_ops);

CREATE INDEX IF NOT EXISTS idx_candidates_mother_phonetic_trgm
  ON candidate_profiles USING gin (mother_name_phonetic gin_trgm_ops);

CREATE INDEX IF NOT EXISTS idx_candidates_maternal_family_trgm
  ON candidate_profiles USING gin (maternal_family gin_trgm_ops);

CREATE INDEX IF NOT EXISTS idx_candidates_maternal_phonetic_trgm
  ON candidate_profiles USING gin (maternal_family_phonetic gin_trgm_ops);

-- Phone indexes (stored for display / future lookup)
CREATE INDEX IF NOT EXISTS idx_candidate_phones_trgm
  ON candidate_phones USING gin (phone gin_trgm_ops);

CREATE INDEX IF NOT EXISTS idx_candidate_phones_exact
  ON candidate_phones (phone);

-- Matchmaking & filter indexes
CREATE INDEX IF NOT EXISTS idx_candidates_filter
  ON candidate_profiles (approval_status, is_active, category, birth_year, height_inches);

CREATE INDEX IF NOT EXISTS idx_candidates_sub_caste
  ON candidate_profiles (sub_caste_normalized);

CREATE INDEX IF NOT EXISTS idx_candidates_city
  ON candidate_profiles (work_city);

-- Path B: swipes, shortlists, claims, matches, chat
CREATE UNIQUE INDEX IF NOT EXISTS idx_swipes_actor_candidate
  ON swipes (actor_user_id, candidate_id);

CREATE INDEX IF NOT EXISTS idx_swipes_actor_created
  ON swipes (actor_user_id, updated_at DESC);

CREATE UNIQUE INDEX IF NOT EXISTS idx_shortlists_actor_candidate
  ON shortlists (actor_user_id, candidate_id);

CREATE UNIQUE INDEX IF NOT EXISTS idx_profile_claims_pending_unique
  ON profile_claims (user_id, candidate_id)
  WHERE status = 'pending';

CREATE INDEX IF NOT EXISTS idx_profile_claims_status
  ON profile_claims (status, created_at DESC);

CREATE UNIQUE INDEX IF NOT EXISTS idx_matches_pair
  ON matches (user_a_id, user_b_id);

CREATE UNIQUE INDEX IF NOT EXISTS idx_conversations_pair
  ON conversations (participant_a_id, participant_b_id);

CREATE INDEX IF NOT EXISTS idx_messages_conversation_created
  ON messages (conversation_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_audit_logs_entity
  ON audit_logs (entity_type, entity_id, created_at DESC);
