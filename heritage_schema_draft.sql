-- Heritage Roots: normalised schema (BCNF/4NF).
-- Replaces the first-generation tables. Existing records are copied across in the
-- same transaction, so either everything moves or nothing changes. Accounts
-- (auth.users) and stored files are not touched.

CREATE EXTENSION IF NOT EXISTS pg_trgm WITH SCHEMA extensions;

-- 1. Set the existing records aside ------------------------------------------------

-- Stop rather than lose anything that has no place in the new layout.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.relationships WHERE relationship_type IN ('sibling', 'other'))
     OR EXISTS (SELECT 1 FROM public.praise_poetry WHERE person_id IS NOT NULL)
     OR EXISTS (SELECT 1 FROM public.profiles WHERE NULLIF(avatar_url, '') IS NOT NULL) THEN
    RAISE EXCEPTION 'Some saved records have no place in the new layout; nothing was changed';
  END IF;
END $$;

CREATE TEMP TABLE old_profiles AS SELECT * FROM public.profiles;
CREATE TEMP TABLE old_families AS SELECT * FROM public.families;
CREATE TEMP TABLE old_family_roles AS SELECT * FROM public.family_roles;
CREATE TEMP TABLE old_family_invites AS SELECT * FROM public.family_invites;
CREATE TEMP TABLE old_clan_profiles AS SELECT * FROM public.clan_profiles;
CREATE TEMP TABLE old_persons AS SELECT * FROM public.persons;
CREATE TEMP TABLE old_relationships AS SELECT * FROM public.relationships;
CREATE TEMP TABLE old_albums AS SELECT * FROM public.albums;
CREATE TEMP TABLE old_media AS SELECT * FROM public.media;
CREATE TEMP TABLE old_praise_poetry AS SELECT * FROM public.praise_poetry;
CREATE TEMP TABLE old_oral_histories AS SELECT * FROM public.oral_histories;
CREATE TEMP TABLE old_timeline_events AS SELECT * FROM public.timeline_events;
CREATE TEMP TABLE old_family_stories AS SELECT * FROM public.family_stories;

DROP TABLE public.relationships, public.praise_poetry, public.oral_histories, public.timeline_events,
  public.family_stories, public.media, public.albums, public.clan_profiles, public.persons,
  public.family_invites, public.family_roles, public.families, public.profiles;
DROP FUNCTION public.create_family_space(text, text, text, text, date, text);
DROP FUNCTION public.save_audio_memory(uuid, text, text, text, uuid, uuid, date);
DROP FUNCTION public.prevent_circular_ancestry();

-- 2. Lookup tables -----------------------------------------------------------------

CREATE TABLE public.jurisdictions (
  country_code text PRIMARY KEY,
  country_name text NOT NULL,
  minor_age_threshold smallint NOT NULL DEFAULT 18 CHECK (minor_age_threshold BETWEEN 1 AND 30)
);
CREATE TABLE public.languages (code text PRIMARY KEY, label text NOT NULL, sort_order smallint NOT NULL DEFAULT 0, is_active boolean NOT NULL DEFAULT true);
CREATE TABLE public.parentage_types (code text PRIMARY KEY, label text NOT NULL, sort_order smallint NOT NULL DEFAULT 0, is_active boolean NOT NULL DEFAULT true);
CREATE TABLE public.union_types (code text PRIMARY KEY, label text NOT NULL, sort_order smallint NOT NULL DEFAULT 0, is_active boolean NOT NULL DEFAULT true);
CREATE TABLE public.union_statuses (code text PRIMARY KEY, label text NOT NULL, sort_order smallint NOT NULL DEFAULT 0, is_active boolean NOT NULL DEFAULT true);
CREATE TABLE public.certainty_levels (code text PRIMARY KEY, label text NOT NULL, sort_order smallint NOT NULL DEFAULT 0, is_active boolean NOT NULL DEFAULT true);
CREATE TABLE public.date_precisions (code text PRIMARY KEY, label text NOT NULL, sort_order smallint NOT NULL DEFAULT 0, is_active boolean NOT NULL DEFAULT true);
CREATE TABLE public.source_types (code text PRIMARY KEY, label text NOT NULL, sort_order smallint NOT NULL DEFAULT 0, is_active boolean NOT NULL DEFAULT true);
CREATE TABLE public.clan_affiliation_types (code text PRIMARY KEY, label text NOT NULL, sort_order smallint NOT NULL DEFAULT 0, is_active boolean NOT NULL DEFAULT true);
CREATE TABLE public.story_origins (code text PRIMARY KEY, label text NOT NULL, sort_order smallint NOT NULL DEFAULT 0, is_active boolean NOT NULL DEFAULT true);

INSERT INTO public.jurisdictions (country_code, country_name, minor_age_threshold) VALUES
  ('ZA', 'South Africa', 18), ('BW', 'Botswana', 18), ('NA', 'Namibia', 18), ('ZW', 'Zimbabwe', 18),
  ('NG', 'Nigeria', 18), ('KE', 'Kenya', 18), ('GH', 'Ghana', 18), ('GB', 'United Kingdom', 18),
  ('US', 'United States', 18), ('OTHER', 'Another country', 18);
INSERT INTO public.languages (code, label, sort_order) VALUES
  ('en', 'English', 1), ('zu', 'isiZulu', 2), ('xh', 'isiXhosa', 3), ('st', 'Sesotho', 4),
  ('tn', 'Setswana', 5), ('nso', 'Sepedi', 6), ('ts', 'Xitsonga', 7), ('ve', 'Tshivenda', 8),
  ('ss', 'siSwati', 9), ('nr', 'isiNdebele', 10), ('af', 'Afrikaans', 11), ('other', 'Another language', 99);
INSERT INTO public.parentage_types (code, label, sort_order) VALUES
  ('biological', 'Biological', 1), ('adoptive', 'Adoptive', 2), ('step', 'Step', 3), ('foster', 'Foster', 4), ('guardian', 'Guardian', 5);
INSERT INTO public.union_types (code, label, sort_order) VALUES
  ('customary_marriage', 'Customary marriage', 1), ('civil_marriage', 'Civil marriage', 2),
  ('religious_marriage', 'Religious marriage', 3), ('unmarried_partner', 'Unmarried partner', 4);
INSERT INTO public.union_statuses (code, label, sort_order) VALUES
  ('current', 'Current', 1), ('former', 'Former', 2), ('widowed', 'Widowed', 3), ('separated', 'Separated', 4);
INSERT INTO public.certainty_levels (code, label, sort_order) VALUES
  ('confirmed', 'Confirmed', 1), ('oral_tradition', 'Oral tradition', 2), ('uncertain', 'Uncertain', 3), ('disputed', 'Disputed', 4);
INSERT INTO public.date_precisions (code, label, sort_order) VALUES
  ('exact', 'Exact date', 1), ('month', 'Month and year', 2), ('year', 'Year only', 3),
  ('decade', 'Decade', 4), ('circa', 'Around this time', 5), ('unknown', 'Unknown', 6);
INSERT INTO public.source_types (code, label, sort_order) VALUES
  ('documented', 'Documented', 1), ('oral_tradition', 'Oral tradition', 2), ('family_memory', 'Family memory', 3);
INSERT INTO public.clan_affiliation_types (code, label, sort_order) VALUES
  ('paternal', 'Through the father', 1), ('maternal', 'Through the mother', 2), ('marital', 'By marriage', 3), ('adopted', 'By adoption', 4);
INSERT INTO public.story_origins (code, label, sort_order) VALUES
  ('human_written', 'Written by family', 1), ('ai_draft', 'AI draft', 2), ('ai_edited', 'AI draft, edited by family', 3);

-- 3. Core tables -------------------------------------------------------------------
-- Family-scoped foreign keys always include family_id, so a record can only point at
-- records of its own family.

CREATE TABLE public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name text NOT NULL DEFAULT '',
  avatar_storage_path text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.families (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  surname text NOT NULL CHECK (btrim(surname) <> ''),
  motto text NOT NULL DEFAULT '',
  description text NOT NULL DEFAULT '',
  country_code text NOT NULL DEFAULT 'ZA' REFERENCES public.jurisdictions(country_code),
  cover_storage_path text,
  created_by uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.family_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id uuid NOT NULL REFERENCES public.families(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('owner', 'editor', 'viewer')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (family_id, id),
  CONSTRAINT family_roles_family_id_user_id_key UNIQUE (family_id, user_id)
);

CREATE TABLE public.family_invites (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id uuid NOT NULL REFERENCES public.families(id) ON DELETE CASCADE,
  token uuid NOT NULL UNIQUE DEFAULT gen_random_uuid(),
  role text NOT NULL DEFAULT 'viewer' CHECK (role IN ('editor', 'viewer')),
  invited_email text,
  created_by uuid NOT NULL REFERENCES public.profiles(id),
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '14 days'),
  accepted_at timestamptz,
  accepted_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (family_id, id)
);

CREATE TABLE public.clan_profiles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id uuid NOT NULL REFERENCES public.families(id) ON DELETE CASCADE,
  clan_name text NOT NULL CHECK (btrim(clan_name) <> ''),
  clan_branch text NOT NULL DEFAULT '',
  totem text NOT NULL DEFAULT '',
  ancestral_village text NOT NULL DEFAULT '',
  province text NOT NULL DEFAULT '',
  traditional_leadership text NOT NULL DEFAULT '',
  language_code text REFERENCES public.languages(code),
  origin_story text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (family_id, id)
);

CREATE TABLE public.clan_surname_variants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id uuid NOT NULL REFERENCES public.families(id) ON DELETE CASCADE,
  clan_profile_id uuid NOT NULL,
  surname_variant text NOT NULL CHECK (btrim(surname_variant) <> ''),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (family_id, id),
  UNIQUE (clan_profile_id, surname_variant),
  FOREIGN KEY (family_id, clan_profile_id) REFERENCES public.clan_profiles(family_id, id) ON DELETE CASCADE
);

CREATE TABLE public.persons (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id uuid NOT NULL REFERENCES public.families(id) ON DELETE CASCADE,
  full_name text NOT NULL CHECK (btrim(full_name) <> ''),
  surname text NOT NULL DEFAULT '',
  maiden_surname text NOT NULL DEFAULT '',
  praise_name text NOT NULL DEFAULT '',
  gender text NOT NULL DEFAULT 'unspecified' CHECK (gender IN ('male', 'female', 'other', 'unspecified')),
  is_living boolean NOT NULL DEFAULT true,
  minor_override boolean DEFAULT NULL,
  country_code text REFERENCES public.jurisdictions(country_code),
  birth_year smallint CHECK (birth_year BETWEEN 1 AND 9999),
  birth_month smallint CHECK (birth_month BETWEEN 1 AND 12),
  birth_day smallint CHECK (birth_day BETWEEN 1 AND 31),
  birth_precision_code text NOT NULL DEFAULT 'unknown' REFERENCES public.date_precisions(code),
  birth_sort_date date,
  death_year smallint CHECK (death_year BETWEEN 1 AND 9999),
  death_month smallint CHECK (death_month BETWEEN 1 AND 12),
  death_day smallint CHECK (death_day BETWEEN 1 AND 31),
  death_precision_code text NOT NULL DEFAULT 'unknown' REFERENCES public.date_precisions(code),
  death_sort_date date,
  birth_place text NOT NULL DEFAULT '',
  resting_place text NOT NULL DEFAULT '',
  biography text NOT NULL DEFAULT '',
  avatar_storage_path text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (family_id, id),
  CONSTRAINT persons_living_has_no_death_date CHECK (NOT (is_living = true AND (death_year IS NOT NULL OR death_month IS NOT NULL OR death_day IS NOT NULL))),
  CONSTRAINT persons_birth_parts CHECK ((birth_month IS NULL OR birth_year IS NOT NULL) AND (birth_day IS NULL OR birth_month IS NOT NULL)),
  CONSTRAINT persons_death_parts CHECK ((death_month IS NULL OR death_year IS NOT NULL) AND (death_day IS NULL OR death_month IS NOT NULL))
);

-- The affiliation type may be left empty: families often know the clan but not the line it came through.
CREATE TABLE public.person_clan_affiliations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id uuid NOT NULL REFERENCES public.families(id) ON DELETE CASCADE,
  person_id uuid NOT NULL,
  clan_profile_id uuid NOT NULL,
  affiliation_type_code text REFERENCES public.clan_affiliation_types(code),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (family_id, id),
  UNIQUE NULLS NOT DISTINCT (person_id, clan_profile_id, affiliation_type_code),
  FOREIGN KEY (family_id, person_id) REFERENCES public.persons(family_id, id) ON DELETE CASCADE,
  FOREIGN KEY (family_id, clan_profile_id) REFERENCES public.clan_profiles(family_id, id) ON DELETE CASCADE
);

CREATE TABLE public.person_cultural_affiliations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id uuid NOT NULL REFERENCES public.families(id) ON DELETE CASCADE,
  person_id uuid NOT NULL,
  affiliation_label text NOT NULL CHECK (btrim(affiliation_label) <> ''),
  language_code text REFERENCES public.languages(code),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (family_id, id),
  UNIQUE (person_id, affiliation_label),
  FOREIGN KEY (family_id, person_id) REFERENCES public.persons(family_id, id) ON DELETE CASCADE
);

-- The union type may be left empty when the family has not said what kind of marriage it was.
CREATE TABLE public.unions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id uuid NOT NULL REFERENCES public.families(id) ON DELETE CASCADE,
  union_type_code text REFERENCES public.union_types(code),
  status_code text NOT NULL DEFAULT 'current' REFERENCES public.union_statuses(code),
  union_order smallint NOT NULL DEFAULT 1 CHECK (union_order > 0),
  start_year smallint CHECK (start_year BETWEEN 1 AND 9999),
  end_year smallint CHECK (end_year BETWEEN 1 AND 9999),
  location text NOT NULL DEFAULT '',
  certainty_code text NOT NULL DEFAULT 'confirmed' REFERENCES public.certainty_levels(code),
  notes text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (family_id, id),
  CHECK (end_year >= start_year)
);

CREATE TABLE public.union_partners (
  family_id uuid NOT NULL REFERENCES public.families(id) ON DELETE CASCADE,
  union_id uuid NOT NULL,
  person_id uuid NOT NULL,
  PRIMARY KEY (union_id, person_id),
  FOREIGN KEY (family_id, union_id) REFERENCES public.unions(family_id, id) ON DELETE CASCADE,
  FOREIGN KEY (family_id, person_id) REFERENCES public.persons(family_id, id) ON DELETE CASCADE
);

CREATE TABLE public.parent_child_links (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id uuid NOT NULL REFERENCES public.families(id) ON DELETE CASCADE,
  parent_person_id uuid NOT NULL,
  child_person_id uuid NOT NULL,
  union_id uuid,
  parentage_type_code text NOT NULL DEFAULT 'biological' REFERENCES public.parentage_types(code),
  certainty_code text NOT NULL DEFAULT 'confirmed' REFERENCES public.certainty_levels(code),
  source_notes text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (family_id, id),
  UNIQUE (parent_person_id, child_person_id),
  CONSTRAINT parent_child_links_different_people CHECK (parent_person_id <> child_person_id),
  FOREIGN KEY (family_id, parent_person_id) REFERENCES public.persons(family_id, id) ON DELETE CASCADE,
  FOREIGN KEY (family_id, child_person_id) REFERENCES public.persons(family_id, id) ON DELETE CASCADE,
  FOREIGN KEY (family_id, union_id) REFERENCES public.unions(family_id, id) ON DELETE SET NULL (union_id),
  -- A child can only be placed in a union that this parent belongs to.
  CONSTRAINT parent_child_links_parent_in_union FOREIGN KEY (union_id, parent_person_id)
    REFERENCES public.union_partners(union_id, person_id) MATCH SIMPLE ON DELETE SET NULL (union_id)
);

CREATE TABLE public.albums (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id uuid NOT NULL REFERENCES public.families(id) ON DELETE CASCADE,
  title text NOT NULL,
  description text NOT NULL DEFAULT '',
  created_by uuid NOT NULL REFERENCES public.profiles(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (family_id, id)
);

CREATE TABLE public.media (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id uuid NOT NULL REFERENCES public.families(id) ON DELETE CASCADE,
  album_id uuid,
  media_type text NOT NULL CHECK (media_type IN ('photo', 'audio', 'document')),
  mime_type text NOT NULL DEFAULT 'application/octet-stream',
  file_size_bytes bigint CHECK (file_size_bytes >= 0),
  thumb_storage_path text,
  web_storage_path text NOT NULL,
  caption text NOT NULL DEFAULT '',
  event_year smallint CHECK (event_year BETWEEN 1 AND 9999),
  event_month smallint CHECK (event_month BETWEEN 1 AND 12),
  event_day smallint CHECK (event_day BETWEEN 1 AND 31),
  date_precision_code text NOT NULL DEFAULT 'unknown' REFERENCES public.date_precisions(code),
  sort_date date,
  uploaded_by uuid NOT NULL REFERENCES public.profiles(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (family_id, id),
  CHECK ((event_month IS NULL OR event_year IS NOT NULL) AND (event_day IS NULL OR event_month IS NOT NULL)),
  FOREIGN KEY (family_id, album_id) REFERENCES public.albums(family_id, id) ON DELETE SET NULL (album_id)
);

CREATE TABLE public.media_person_tags (
  family_id uuid NOT NULL REFERENCES public.families(id) ON DELETE CASCADE,
  media_id uuid NOT NULL,
  person_id uuid NOT NULL,
  PRIMARY KEY (media_id, person_id),
  FOREIGN KEY (family_id, media_id) REFERENCES public.media(family_id, id) ON DELETE CASCADE,
  FOREIGN KEY (family_id, person_id) REFERENCES public.persons(family_id, id) ON DELETE CASCADE
);

CREATE TABLE public.praise_poetry (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id uuid NOT NULL REFERENCES public.families(id) ON DELETE CASCADE,
  clan_profile_id uuid,
  poetry_type text NOT NULL CHECK (poetry_type IN ('dithoko', 'izithakazelo', 'clan_praises', 'family_motto')),
  title text NOT NULL,
  vernacular_text text NOT NULL,
  translation_text text NOT NULL DEFAULT '',
  language_code text REFERENCES public.languages(code),
  audio_media_id uuid,
  reciter_person_id uuid,
  reciter_label text,
  source_type_code text NOT NULL DEFAULT 'family_memory' REFERENCES public.source_types(code),
  created_by uuid NOT NULL REFERENCES public.profiles(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (family_id, id),
  CONSTRAINT praise_poetry_one_reciter CHECK (NOT (reciter_person_id IS NOT NULL AND reciter_label IS NOT NULL)),
  FOREIGN KEY (family_id, clan_profile_id) REFERENCES public.clan_profiles(family_id, id) ON DELETE SET NULL (clan_profile_id),
  FOREIGN KEY (family_id, audio_media_id) REFERENCES public.media(family_id, id) ON DELETE SET NULL (audio_media_id),
  FOREIGN KEY (family_id, reciter_person_id) REFERENCES public.persons(family_id, id) ON DELETE SET NULL (reciter_person_id)
);

CREATE TABLE public.oral_histories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id uuid NOT NULL REFERENCES public.families(id) ON DELETE CASCADE,
  media_id uuid UNIQUE,
  storyteller_person_id uuid,
  title text NOT NULL,
  summary text NOT NULL DEFAULT '',
  transcript text NOT NULL DEFAULT '',
  language_code text REFERENCES public.languages(code),
  source_type_code text NOT NULL DEFAULT 'family_memory' REFERENCES public.source_types(code),
  recorded_location text NOT NULL DEFAULT '',
  era_year smallint CHECK (era_year BETWEEN 1 AND 9999),
  era_month smallint CHECK (era_month BETWEEN 1 AND 12),
  era_day smallint CHECK (era_day BETWEEN 1 AND 31),
  date_precision_code text NOT NULL DEFAULT 'unknown' REFERENCES public.date_precisions(code),
  sort_date date,
  created_by uuid NOT NULL REFERENCES public.profiles(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (family_id, id),
  CHECK ((era_month IS NULL OR era_year IS NOT NULL) AND (era_day IS NULL OR era_month IS NOT NULL)),
  FOREIGN KEY (family_id, media_id) REFERENCES public.media(family_id, id) ON DELETE SET NULL (media_id),
  FOREIGN KEY (family_id, storyteller_person_id) REFERENCES public.persons(family_id, id) ON DELETE SET NULL (storyteller_person_id)
);

CREATE TABLE public.oral_history_persons (
  family_id uuid NOT NULL REFERENCES public.families(id) ON DELETE CASCADE,
  oral_history_id uuid NOT NULL,
  person_id uuid NOT NULL,
  PRIMARY KEY (oral_history_id, person_id),
  FOREIGN KEY (family_id, oral_history_id) REFERENCES public.oral_histories(family_id, id) ON DELETE CASCADE,
  FOREIGN KEY (family_id, person_id) REFERENCES public.persons(family_id, id) ON DELETE CASCADE
);

CREATE TABLE public.timeline_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id uuid NOT NULL REFERENCES public.families(id) ON DELETE CASCADE,
  event_type text NOT NULL CHECK (event_type IN ('birth', 'death', 'marriage', 'relocation', 'milestone')),
  title text NOT NULL,
  description text NOT NULL DEFAULT '',
  location text NOT NULL DEFAULT '',
  event_year smallint CHECK (event_year BETWEEN 1 AND 9999),
  event_month smallint CHECK (event_month BETWEEN 1 AND 12),
  event_day smallint CHECK (event_day BETWEEN 1 AND 31),
  date_precision_code text NOT NULL DEFAULT 'unknown' REFERENCES public.date_precisions(code),
  sort_date date,
  source_type_code text NOT NULL DEFAULT 'family_memory' REFERENCES public.source_types(code),
  media_id uuid,
  oral_history_id uuid,
  created_by uuid NOT NULL REFERENCES public.profiles(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (family_id, id),
  CONSTRAINT timeline_events_one_source_record CHECK (NOT (media_id IS NOT NULL AND oral_history_id IS NOT NULL)),
  CHECK ((event_month IS NULL OR event_year IS NOT NULL) AND (event_day IS NULL OR event_month IS NOT NULL)),
  FOREIGN KEY (family_id, media_id) REFERENCES public.media(family_id, id) ON DELETE SET NULL (media_id),
  FOREIGN KEY (family_id, oral_history_id) REFERENCES public.oral_histories(family_id, id) ON DELETE SET NULL (oral_history_id)
);

CREATE TABLE public.timeline_event_persons (
  family_id uuid NOT NULL REFERENCES public.families(id) ON DELETE CASCADE,
  timeline_event_id uuid NOT NULL,
  person_id uuid NOT NULL,
  PRIMARY KEY (timeline_event_id, person_id),
  FOREIGN KEY (family_id, timeline_event_id) REFERENCES public.timeline_events(family_id, id) ON DELETE CASCADE,
  FOREIGN KEY (family_id, person_id) REFERENCES public.persons(family_id, id) ON DELETE CASCADE
);

CREATE TABLE public.family_stories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id uuid NOT NULL REFERENCES public.families(id) ON DELETE CASCADE,
  title text NOT NULL DEFAULT 'Our family story',
  story_content text NOT NULL,
  story_origin_code text NOT NULL DEFAULT 'human_written' REFERENCES public.story_origins(code),
  created_by uuid NOT NULL REFERENCES public.profiles(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (family_id, id)
);

CREATE TABLE public.ai_generation_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id uuid NOT NULL REFERENCES public.families(id) ON DELETE CASCADE,
  story_id uuid,
  triggered_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  model_name text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (family_id, id),
  FOREIGN KEY (family_id, story_id) REFERENCES public.family_stories(family_id, id) ON DELETE SET NULL (story_id)
);

CREATE TABLE public.audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id uuid NOT NULL REFERENCES public.families(id) ON DELETE CASCADE,
  actor_user_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  table_name text NOT NULL,
  record_id uuid NOT NULL,
  action text NOT NULL CHECK (action IN ('insert', 'update', 'delete')),
  summary text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (family_id, id)
);

-- 4. Indexes -----------------------------------------------------------------------
-- UNIQUE (family_id, id) already serves every lookup by family alone. Lookup codes are
-- never changed or removed, so their referencing columns are not indexed.

CREATE INDEX families_created_by_idx ON public.families (created_by);
CREATE INDEX family_roles_user_idx ON public.family_roles (user_id, family_id);
CREATE INDEX family_invites_family_created_idx ON public.family_invites (family_id, created_at DESC);
CREATE INDEX family_invites_created_by_idx ON public.family_invites (created_by);
CREATE INDEX family_invites_accepted_by_idx ON public.family_invites (accepted_by);
CREATE INDEX clan_surname_variants_clan_idx ON public.clan_surname_variants (family_id, clan_profile_id);
CREATE INDEX person_clan_affiliations_person_idx ON public.person_clan_affiliations (family_id, person_id);
CREATE INDEX person_clan_affiliations_clan_idx ON public.person_clan_affiliations (family_id, clan_profile_id);
CREATE INDEX person_cultural_affiliations_person_idx ON public.person_cultural_affiliations (family_id, person_id);
CREATE INDEX union_partners_union_idx ON public.union_partners (family_id, union_id);
CREATE INDEX union_partners_person_idx ON public.union_partners (family_id, person_id);
CREATE INDEX parent_child_links_parent_idx ON public.parent_child_links (family_id, parent_person_id);
CREATE INDEX parent_child_links_child_idx ON public.parent_child_links (family_id, child_person_id);
CREATE INDEX parent_child_links_union_idx ON public.parent_child_links (family_id, union_id);
CREATE INDEX parent_child_links_union_parent_idx ON public.parent_child_links (union_id, parent_person_id);
CREATE INDEX albums_created_by_idx ON public.albums (created_by);
CREATE INDEX media_family_sort_idx ON public.media (family_id, sort_date DESC, id DESC);
CREATE INDEX media_album_idx ON public.media (family_id, album_id);
CREATE INDEX media_uploaded_by_idx ON public.media (uploaded_by);
CREATE INDEX media_person_tags_media_idx ON public.media_person_tags (family_id, media_id);
CREATE INDEX media_person_tags_person_idx ON public.media_person_tags (family_id, person_id);
CREATE INDEX praise_poetry_clan_idx ON public.praise_poetry (family_id, clan_profile_id);
CREATE INDEX praise_poetry_audio_idx ON public.praise_poetry (family_id, audio_media_id);
CREATE INDEX praise_poetry_reciter_idx ON public.praise_poetry (family_id, reciter_person_id);
CREATE INDEX praise_poetry_created_by_idx ON public.praise_poetry (created_by);
CREATE INDEX oral_histories_family_sort_idx ON public.oral_histories (family_id, sort_date DESC, id DESC);
CREATE INDEX oral_histories_media_idx ON public.oral_histories (family_id, media_id);
CREATE INDEX oral_histories_storyteller_idx ON public.oral_histories (family_id, storyteller_person_id);
CREATE INDEX oral_histories_created_by_idx ON public.oral_histories (created_by);
CREATE INDEX oral_history_persons_history_idx ON public.oral_history_persons (family_id, oral_history_id);
CREATE INDEX oral_history_persons_person_idx ON public.oral_history_persons (family_id, person_id);
CREATE INDEX timeline_events_family_sort_idx ON public.timeline_events (family_id, sort_date DESC, id DESC);
CREATE INDEX timeline_events_media_idx ON public.timeline_events (family_id, media_id);
CREATE INDEX timeline_events_oral_history_idx ON public.timeline_events (family_id, oral_history_id);
CREATE INDEX timeline_events_created_by_idx ON public.timeline_events (created_by);
CREATE INDEX timeline_event_persons_event_idx ON public.timeline_event_persons (family_id, timeline_event_id);
CREATE INDEX timeline_event_persons_person_idx ON public.timeline_event_persons (family_id, person_id);
CREATE INDEX family_stories_created_by_idx ON public.family_stories (created_by);
CREATE INDEX ai_generation_logs_family_created_idx ON public.ai_generation_logs (family_id, created_at DESC);
CREATE INDEX ai_generation_logs_story_idx ON public.ai_generation_logs (family_id, story_id);
CREATE INDEX ai_generation_logs_triggered_by_idx ON public.ai_generation_logs (triggered_by);
CREATE INDEX audit_logs_family_created_idx ON public.audit_logs (family_id, created_at DESC);
CREATE INDEX audit_logs_actor_idx ON public.audit_logs (actor_user_id);
CREATE INDEX persons_names_trgm_idx ON public.persons USING gin
  (full_name extensions.gin_trgm_ops, surname extensions.gin_trgm_ops, maiden_surname extensions.gin_trgm_ops, praise_name extensions.gin_trgm_ops);
CREATE INDEX clan_profiles_name_trgm_idx ON public.clan_profiles USING gin (clan_name extensions.gin_trgm_ops);
CREATE INDEX clan_surname_variants_trgm_idx ON public.clan_surname_variants USING gin (surname_variant extensions.gin_trgm_ops);

-- 5. Access helpers ----------------------------------------------------------------

-- Access now comes only from family_roles: having created a family grants nothing by itself.
CREATE OR REPLACE FUNCTION public.has_family_access(target_family_id uuid, minimum_role text DEFAULT 'viewer')
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.family_roles AS fr
    WHERE fr.family_id = target_family_id
      AND fr.user_id = (SELECT auth.uid())
      AND CASE minimum_role
        WHEN 'viewer' THEN fr.role IN ('owner', 'editor', 'viewer')
        WHEN 'editor' THEN fr.role IN ('owner', 'editor')
        WHEN 'owner' THEN fr.role = 'owner'
        ELSE false
      END
  )
$$;

-- The same rule as a list, so a policy works it out once per query instead of once per row.
CREATE FUNCTION public.accessible_family_ids(minimum_role text DEFAULT 'viewer')
RETURNS SETOF uuid
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT fr.family_id FROM public.family_roles AS fr
  WHERE fr.user_id = (SELECT auth.uid())
    AND CASE minimum_role
      WHEN 'viewer' THEN fr.role IN ('owner', 'editor', 'viewer')
      WHEN 'editor' THEN fr.role IN ('owner', 'editor')
      WHEN 'owner' THEN fr.role = 'owner'
      ELSE false
    END
$$;
REVOKE EXECUTE ON FUNCTION public.accessible_family_ids(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.accessible_family_ids(text) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.can_view_family_profile(target_user_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT target_user_id = (SELECT auth.uid()) OR EXISTS (
    SELECT 1
      FROM public.family_roles AS viewer_role
      JOIN public.family_roles AS shared_role ON shared_role.family_id = viewer_role.family_id
     WHERE viewer_role.user_id = (SELECT auth.uid())
       AND shared_role.user_id = target_user_id
  )
$$;

CREATE OR REPLACE FUNCTION public.storage_path_family_id(path text)
RETURNS uuid
LANGUAGE sql IMMUTABLE
SET search_path = public
AS $$
  SELECT CASE
    WHEN split_part(path, '/', 1) ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    THEN split_part(path, '/', 1)::uuid
    ELSE NULL
  END
$$;

-- Account photos live under profiles/<account id>/ in the same private bucket.
CREATE FUNCTION public.storage_path_profile_id(path text)
RETURNS uuid
LANGUAGE sql IMMUTABLE
SET search_path = public
AS $$
  SELECT CASE
    WHEN split_part(path, '/', 1) = 'profiles'
     AND split_part(path, '/', 2) ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    THEN split_part(path, '/', 2)::uuid
    ELSE NULL
  END
$$;
REVOKE EXECUTE ON FUNCTION public.storage_path_profile_id(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.storage_path_profile_id(text) TO authenticated, service_role;

-- 6. Triggers ----------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.lock_record_family_and_attribution()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.family_id IS DISTINCT FROM OLD.family_id THEN
    RAISE EXCEPTION 'A record cannot be moved to another family' USING ERRCODE = '42501';
  END IF;
  IF TG_ARGV[0] = 'created_by' THEN
    NEW.created_by := OLD.created_by;
  ELSIF TG_ARGV[0] = 'uploaded_by' THEN
    NEW.uploaded_by := OLD.uploaded_by;
  END IF;
  RETURN NEW;
END;
$$;

CREATE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

-- A date is saved as its known parts; these work out how exact it is and where it sorts.
CREATE FUNCTION public.heritage_date_precision(y smallint, m smallint, d smallint, chosen text)
RETURNS text
LANGUAGE sql IMMUTABLE
SET search_path = public
AS $$
  SELECT CASE
    WHEN y IS NULL THEN 'unknown'
    WHEN chosen IN ('circa', 'decade') THEN chosen
    WHEN d IS NOT NULL THEN 'exact'
    WHEN m IS NOT NULL THEN 'month'
    ELSE 'year'
  END
$$;
REVOKE EXECUTE ON FUNCTION public.heritage_date_precision(smallint, smallint, smallint, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.heritage_date_precision(smallint, smallint, smallint, text) TO authenticated, service_role;

CREATE FUNCTION public.set_person_sort_dates()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.birth_precision_code := public.heritage_date_precision(NEW.birth_year, NEW.birth_month, NEW.birth_day, NEW.birth_precision_code);
  NEW.birth_sort_date := make_date(NEW.birth_year, COALESCE(NEW.birth_month, 1), COALESCE(NEW.birth_day, 1));
  NEW.death_precision_code := public.heritage_date_precision(NEW.death_year, NEW.death_month, NEW.death_day, NEW.death_precision_code);
  NEW.death_sort_date := make_date(NEW.death_year, COALESCE(NEW.death_month, 1), COALESCE(NEW.death_day, 1));
  RETURN NEW;
END;
$$;

CREATE FUNCTION public.set_event_sort_date()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.date_precision_code := public.heritage_date_precision(NEW.event_year, NEW.event_month, NEW.event_day, NEW.date_precision_code);
  NEW.sort_date := make_date(NEW.event_year, COALESCE(NEW.event_month, 1), COALESCE(NEW.event_day, 1));
  RETURN NEW;
END;
$$;

CREATE FUNCTION public.set_era_sort_date()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.date_precision_code := public.heritage_date_precision(NEW.era_year, NEW.era_month, NEW.era_day, NEW.date_precision_code);
  NEW.sort_date := make_date(NEW.era_year, COALESCE(NEW.era_month, 1), COALESCE(NEW.era_day, 1));
  RETURN NEW;
END;
$$;

CREATE FUNCTION public.prevent_circular_ancestry()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'UPDATE'
     AND NEW.parent_person_id = OLD.parent_person_id
     AND NEW.child_person_id = OLD.child_person_id THEN
    RETURN NEW;
  END IF;
  -- One change to a family's ancestry at a time, so two opposite links cannot both slip in.
  PERFORM 1 FROM public.families WHERE id = NEW.family_id FOR UPDATE;
  IF EXISTS (
    WITH RECURSIVE descendants(id) AS (
      SELECT NEW.child_person_id
      UNION
      SELECT link.child_person_id
        FROM public.parent_child_links AS link
        JOIN descendants ON link.parent_person_id = descendants.id
       WHERE link.family_id = NEW.family_id AND link.id <> NEW.id
    )
    SELECT 1 FROM descendants WHERE id = NEW.parent_person_id
  ) THEN
    RAISE EXCEPTION 'This connection would create circular ancestry. A person cannot be their own ancestor.' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;

-- A union needs at least two people: removing one of the last two removes the union too.
CREATE FUNCTION public.remove_empty_union()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  DELETE FROM public.unions AS u
   WHERE u.id = OLD.union_id
     AND (SELECT count(*) FROM public.union_partners AS up WHERE up.union_id = OLD.union_id) < 2;
  RETURN NULL;
END;
$$;

CREATE FUNCTION public.record_audit_log()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  after_row jsonb := CASE WHEN TG_OP = 'DELETE' THEN NULL ELSE to_jsonb(NEW) END;
  before_row jsonb := CASE WHEN TG_OP = 'INSERT' THEN NULL ELSE to_jsonb(OLD) END;
  this_row jsonb := COALESCE(after_row, before_row);
  subject text;
BEGIN
  IF TG_TABLE_NAME = 'persons' THEN
    subject := this_row ->> 'full_name';
  ELSIF TG_TABLE_NAME = 'parent_child_links' THEN
    subject := format('%s as a parent of %s',
      COALESCE((SELECT full_name FROM public.persons WHERE id = (this_row ->> 'parent_person_id')::uuid), 'a deleted person'),
      COALESCE((SELECT full_name FROM public.persons WHERE id = (this_row ->> 'child_person_id')::uuid), 'a deleted person'));
  ELSIF TG_TABLE_NAME = 'unions' THEN
    subject := 'a partnership';
  ELSE
    subject := format('%s as %s',
      COALESCE((SELECT NULLIF(display_name, '') FROM public.profiles WHERE id = (this_row ->> 'user_id')::uuid), 'a relative'),
      CASE WHEN TG_OP = 'UPDATE' THEN format('%s (was %s)', after_row ->> 'role', before_row ->> 'role') ELSE this_row ->> 'role' END);
  END IF;

  -- When a whole family is being deleted its history goes with it.
  INSERT INTO public.audit_logs (family_id, actor_user_id, table_name, record_id, action, summary)
  SELECT f.id, (SELECT p.id FROM public.profiles AS p WHERE p.id = auth.uid()), TG_TABLE_NAME, (this_row ->> 'id')::uuid, lower(TG_OP),
         CASE TG_OP WHEN 'INSERT' THEN 'Added ' WHEN 'UPDATE' THEN 'Changed ' ELSE 'Removed ' END || subject
    FROM public.families AS f
   WHERE f.id = (this_row ->> 'family_id')::uuid;
  RETURN NULL;
END;
$$;

REVOKE ALL ON FUNCTION public.set_updated_at(), public.set_person_sort_dates(), public.set_event_sort_date(),
  public.set_era_sort_date(), public.prevent_circular_ancestry(), public.remove_empty_union(), public.record_audit_log()
  FROM PUBLIC, anon, authenticated;

CREATE TRIGGER prevent_family_creator_change BEFORE UPDATE ON public.families
  FOR EACH ROW EXECUTE FUNCTION public.prevent_family_creator_change();
CREATE TRIGGER set_sort_dates BEFORE INSERT OR UPDATE ON public.persons FOR EACH ROW EXECUTE FUNCTION public.set_person_sort_dates();
CREATE TRIGGER set_sort_date BEFORE INSERT OR UPDATE ON public.media FOR EACH ROW EXECUTE FUNCTION public.set_event_sort_date();
CREATE TRIGGER set_sort_date BEFORE INSERT OR UPDATE ON public.timeline_events FOR EACH ROW EXECUTE FUNCTION public.set_event_sort_date();
CREATE TRIGGER set_sort_date BEFORE INSERT OR UPDATE ON public.oral_histories FOR EACH ROW EXECUTE FUNCTION public.set_era_sort_date();
CREATE TRIGGER prevent_circular_ancestry BEFORE INSERT OR UPDATE ON public.parent_child_links
  FOR EACH ROW EXECUTE FUNCTION public.prevent_circular_ancestry();

DO $$
DECLARE
  target text;
  author text;
BEGIN
  FOREACH target IN ARRAY ARRAY['clan_profiles', 'clan_surname_variants', 'persons', 'person_clan_affiliations',
    'person_cultural_affiliations', 'unions', 'union_partners', 'parent_child_links', 'albums', 'media', 'media_person_tags',
    'praise_poetry', 'oral_histories', 'oral_history_persons', 'timeline_events', 'timeline_event_persons', 'family_stories',
    'family_roles', 'family_invites', 'ai_generation_logs', 'audit_logs'] LOOP
    author := CASE
      WHEN target = 'media' THEN 'uploaded_by'
      WHEN target IN ('albums', 'praise_poetry', 'oral_histories', 'timeline_events', 'family_stories', 'family_invites') THEN 'created_by'
      ELSE '' END;
    EXECUTE format('CREATE TRIGGER lock_record_family BEFORE UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.lock_record_family_and_attribution(%L)', target, author);
  END LOOP;
  FOREACH target IN ARRAY ARRAY['profiles', 'families', 'clan_profiles', 'persons', 'unions', 'parent_child_links', 'albums',
    'media', 'praise_poetry', 'oral_histories', 'timeline_events', 'family_stories'] LOOP
    EXECUTE format('CREATE TRIGGER set_updated_at BEFORE UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.set_updated_at()', target);
  END LOOP;
END $$;

-- 7. Copy the existing records -----------------------------------------------------
-- Ids, authors, dates added and invitation links stay the same.

INSERT INTO public.profiles (id, display_name, created_at, updated_at)
  SELECT id, display_name, created_at, updated_at FROM old_profiles;
-- Any account that never got a profile gets one now.
INSERT INTO public.profiles (id, display_name)
  SELECT u.id, COALESCE(NULLIF(u.raw_user_meta_data ->> 'full_name', ''), NULLIF(u.raw_user_meta_data ->> 'name', ''), split_part(COALESCE(u.email, ''), '@', 1), '')
    FROM auth.users AS u
  ON CONFLICT (id) DO NOTHING;

INSERT INTO public.families (id, surname, motto, description, cover_storage_path, created_by, created_at, updated_at)
  SELECT id, COALESCE(NULLIF(btrim(surname), ''), 'Our family'), motto, description, cover_image_url, created_by, created_at, updated_at FROM old_families;
INSERT INTO public.family_roles (id, family_id, user_id, role, created_at)
  SELECT id, family_id, user_id, role, created_at FROM old_family_roles;
-- Creators used to have access without a role; give any who relied on that a real one.
INSERT INTO public.family_roles (family_id, user_id, role)
  SELECT id, created_by, 'owner' FROM old_families ON CONFLICT (family_id, user_id) DO NOTHING;
INSERT INTO public.family_invites (id, family_id, token, role, invited_email, created_by, expires_at, accepted_at, accepted_by, created_at)
  SELECT i.id, i.family_id, i.token, i.role, i.invited_email, i.created_by, i.expires_at, i.accepted_at, p.id, i.created_at
    FROM old_family_invites AS i LEFT JOIN public.profiles AS p ON p.id = i.accepted_by;

CREATE TEMP TABLE old_groups (ethnic_group text, label text, language_code text);
INSERT INTO old_groups VALUES
  ('pedi', 'Pedi / Sepedi', 'nso'), ('tswana', 'Tswana', 'tn'), ('zulu', 'Zulu', 'zu'), ('xhosa', 'Xhosa', 'xh'),
  ('venda', 'Venda', 've'), ('tsonga', 'Tsonga', 'ts'), ('sotho', 'Sotho', 'st'), ('ndebele', 'Ndebele', 'nr'), ('swati', 'Swati', 'ss');

INSERT INTO public.clan_profiles (id, family_id, clan_name, language_code, origin_story, created_at, updated_at)
  SELECT c.id, c.family_id, c.clan_name, g.language_code, c.clan_description, c.created_at, c.updated_at
    FROM old_clan_profiles AS c LEFT JOIN old_groups AS g USING (ethnic_group);

INSERT INTO public.persons (id, family_id, full_name, surname, praise_name, gender, is_living,
    birth_year, birth_month, birth_day, death_year, death_month, death_day,
    birth_place, biography, avatar_storage_path, created_at, updated_at)
  SELECT id, family_id, full_name, surname, praise_name, gender, death_date IS NULL,
    extract(year FROM birth_date), extract(month FROM birth_date), extract(day FROM birth_date),
    extract(year FROM death_date), extract(month FROM death_date), extract(day FROM death_date),
    concat_ws(', ', NULLIF(btrim(home_village), ''), NULLIF(btrim(town_city), ''), NULLIF(btrim(province), '')),
    concat_ws(E'\n\n', NULLIF(biography, ''), NULLIF(clan_description, '')),
    profile_photo_url, created_at, updated_at
    FROM old_persons;

-- A clan written on a person becomes a clan of that family, once per name.
INSERT INTO public.clan_profiles (family_id, clan_name)
  SELECT DISTINCT ON (p.family_id, lower(btrim(p.clan_name))) p.family_id, btrim(p.clan_name)
    FROM old_persons AS p
   WHERE btrim(p.clan_name) <> ''
     AND NOT EXISTS (SELECT 1 FROM public.clan_profiles AS c WHERE c.family_id = p.family_id AND lower(btrim(c.clan_name)) = lower(btrim(p.clan_name)))
   ORDER BY p.family_id, lower(btrim(p.clan_name)), p.created_at;
INSERT INTO public.person_clan_affiliations (family_id, person_id, clan_profile_id)
  SELECT p.family_id, p.id, (SELECT c.id FROM public.clan_profiles AS c
      WHERE c.family_id = p.family_id AND lower(btrim(c.clan_name)) = lower(btrim(p.clan_name)) ORDER BY c.created_at, c.id LIMIT 1)
    FROM old_persons AS p WHERE btrim(p.clan_name) <> '';
INSERT INTO public.person_cultural_affiliations (family_id, person_id, affiliation_label, language_code)
  SELECT p.family_id, p.id, g.label, g.language_code FROM old_persons AS p JOIN old_groups AS g USING (ethnic_group);

-- Partner links become unions. The old "spouse" never said which kind of marriage, so that stays empty.
INSERT INTO public.unions (id, family_id, union_type_code, status_code, certainty_code, notes, created_at)
  SELECT DISTINCT ON (family_id, least(person_id, related_person_id), greatest(person_id, related_person_id))
    id, family_id, CASE WHEN relationship_subtype = 'unmarried_partner' THEN 'unmarried_partner' END,
    CASE WHEN relationship_subtype = 'former_spouse' THEN 'former' ELSE 'current' END, certainty, notes, created_at
    FROM old_relationships WHERE relationship_type = 'spouse'
   ORDER BY family_id, least(person_id, related_person_id), greatest(person_id, related_person_id), created_at;
INSERT INTO public.union_partners (family_id, union_id, person_id)
  SELECT r.family_id, r.id, partner.id
    FROM old_relationships AS r JOIN public.unions AS u ON u.id = r.id
    CROSS JOIN LATERAL (VALUES (r.person_id), (r.related_person_id)) AS partner(id);
-- The same parent and child are linked once; an accidental second copy is dropped.
INSERT INTO public.parent_child_links (id, family_id, parent_person_id, child_person_id, parentage_type_code, certainty_code, source_notes, created_at)
  SELECT DISTINCT ON (parent_id, child_id) id, family_id, parent_id, child_id,
    CASE WHEN relationship_subtype IN ('biological', 'adoptive', 'step', 'foster', 'guardian') THEN relationship_subtype ELSE 'biological' END,
    certainty, notes, created_at
    FROM (SELECT r.*, CASE WHEN relationship_type = 'parent' THEN person_id ELSE related_person_id END AS parent_id,
                 CASE WHEN relationship_type = 'parent' THEN related_person_id ELSE person_id END AS child_id
            FROM old_relationships AS r WHERE relationship_type IN ('parent', 'child')) AS links
   ORDER BY parent_id, child_id, created_at;

INSERT INTO public.albums (id, family_id, title, description, created_by, created_at, updated_at)
  SELECT id, family_id, title, description, created_by, created_at, updated_at FROM old_albums;
INSERT INTO public.media (id, family_id, album_id, media_type, mime_type, file_size_bytes, web_storage_path, caption,
    event_year, event_month, event_day, uploaded_by, created_at)
  SELECT m.id, m.family_id, m.album_id, m.media_type,
    COALESCE(o.metadata ->> 'mimetype', 'application/octet-stream'), (o.metadata ->> 'size')::bigint, m.storage_path,
    COALESCE(NULLIF(m.caption, ''), NULLIF(m.description, ''), m.title),
    extract(year FROM m.recording_date), extract(month FROM m.recording_date), extract(day FROM m.recording_date),
    m.contributor_id, m.created_at
    FROM old_media AS m LEFT JOIN storage.objects AS o ON o.bucket_id = 'heritage-media' AND o.name = m.storage_path;
INSERT INTO public.media_person_tags (family_id, media_id, person_id)
  SELECT family_id, id, person_id FROM old_media WHERE person_id IS NOT NULL;

INSERT INTO public.praise_poetry (id, family_id, poetry_type, title, vernacular_text, created_by, created_at, updated_at)
  SELECT id, family_id, poetry_type, title, content, created_by, created_at, updated_at FROM old_praise_poetry;

INSERT INTO public.oral_histories (id, family_id, media_id, title, summary, era_year, era_month, era_day, created_by, created_at, updated_at)
  SELECT id, family_id, media_id, title, description, extract(year FROM recording_date), extract(month FROM recording_date),
    extract(day FROM recording_date), contributor_id, created_at, updated_at FROM old_oral_histories;
INSERT INTO public.oral_history_persons (family_id, oral_history_id, person_id)
  SELECT family_id, id, person_id FROM old_oral_histories WHERE person_id IS NOT NULL;

INSERT INTO public.timeline_events (id, family_id, event_type, title, description, location, event_year, event_month, event_day, created_by, created_at, updated_at)
  SELECT id, family_id, event_type, title, description, location, extract(year FROM event_date), extract(month FROM event_date),
    extract(day FROM event_date), created_by, created_at, updated_at FROM old_timeline_events;
INSERT INTO public.timeline_event_persons (family_id, timeline_event_id, person_id)
  SELECT family_id, id, person_id FROM old_timeline_events WHERE person_id IS NOT NULL;

-- Until now the app could only save stories written by AI.
INSERT INTO public.family_stories (id, family_id, title, story_content, story_origin_code, created_by, created_at, updated_at)
  SELECT id, family_id, title, story_content, 'ai_draft', created_by, created_at, updated_at FROM old_family_stories;

DROP TABLE old_profiles, old_families, old_family_roles, old_family_invites, old_clan_profiles, old_persons, old_relationships,
  old_albums, old_media, old_praise_poetry, old_oral_histories, old_timeline_events, old_family_stories, old_groups;

-- These two start after the copy, so the copy itself is not logged as activity.
CREATE TRIGGER remove_empty_union AFTER DELETE ON public.union_partners FOR EACH ROW EXECUTE FUNCTION public.remove_empty_union();
CREATE TRIGGER record_audit_log AFTER INSERT OR UPDATE OR DELETE ON public.persons FOR EACH ROW EXECUTE FUNCTION public.record_audit_log();
CREATE TRIGGER record_audit_log AFTER INSERT OR UPDATE OR DELETE ON public.parent_child_links FOR EACH ROW EXECUTE FUNCTION public.record_audit_log();
CREATE TRIGGER record_audit_log AFTER INSERT OR UPDATE OR DELETE ON public.unions FOR EACH ROW EXECUTE FUNCTION public.record_audit_log();
CREATE TRIGGER record_audit_log AFTER INSERT OR UPDATE OR DELETE ON public.family_roles FOR EACH ROW EXECUTE FUNCTION public.record_audit_log();

-- 8. Access rules ------------------------------------------------------------------

DO $$
DECLARE
  target text;
BEGIN
  -- Lookups: any signed-in person reads them; only the platform changes them.
  FOREACH target IN ARRAY ARRAY['jurisdictions', 'languages', 'parentage_types', 'union_types', 'union_statuses', 'certainty_levels',
    'date_precisions', 'source_types', 'clan_affiliation_types', 'story_origins'] LOOP
    EXECUTE format('REVOKE ALL ON public.%I FROM anon, authenticated', target);
    EXECUTE format('GRANT SELECT ON public.%I TO authenticated', target);
    EXECUTE format('GRANT ALL ON public.%I TO service_role', target);
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', target);
    EXECUTE format('CREATE POLICY "Signed-in people read this list" ON public.%I FOR SELECT TO authenticated USING (true)', target);
  END LOOP;

  FOREACH target IN ARRAY ARRAY['profiles', 'families', 'family_roles', 'family_invites', 'clan_profiles', 'clan_surname_variants', 'persons',
    'person_clan_affiliations', 'person_cultural_affiliations', 'unions', 'union_partners', 'parent_child_links', 'albums', 'media',
    'media_person_tags', 'praise_poetry', 'oral_histories', 'oral_history_persons', 'timeline_events', 'timeline_event_persons',
    'family_stories', 'ai_generation_logs', 'audit_logs'] LOOP
    EXECUTE format('REVOKE ALL ON public.%I FROM anon, authenticated', target);
    EXECUTE format('GRANT ALL ON public.%I TO service_role', target);
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', target);
  END LOOP;

  -- Family records: relatives read, Owners and Editors add and change.
  FOREACH target IN ARRAY ARRAY['clan_profiles', 'clan_surname_variants', 'persons', 'person_clan_affiliations', 'person_cultural_affiliations',
    'unions', 'union_partners', 'parent_child_links', 'albums', 'media', 'media_person_tags', 'praise_poetry', 'oral_histories',
    'oral_history_persons', 'timeline_events', 'timeline_event_persons', 'family_stories'] LOOP
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON public.%I TO authenticated', target);
    EXECUTE format('CREATE POLICY "Relatives read" ON public.%I FOR SELECT TO authenticated USING (family_id IN (SELECT public.accessible_family_ids(''viewer'')))', target);
    EXECUTE format('CREATE POLICY "Editors change" ON public.%I FOR UPDATE TO authenticated USING (family_id IN (SELECT public.accessible_family_ids(''editor''))) WITH CHECK (family_id IN (SELECT public.accessible_family_ids(''editor'')))', target);
    -- Whoever adds a credited record is the person it is credited to.
    EXECUTE format('CREATE POLICY "Editors add" ON public.%I FOR INSERT TO authenticated WITH CHECK (%sfamily_id IN (SELECT public.accessible_family_ids(''editor'')))', target,
      CASE WHEN target = 'media' THEN 'uploaded_by = (SELECT auth.uid()) AND '
           WHEN target IN ('albums', 'praise_poetry', 'oral_histories', 'timeline_events', 'family_stories') THEN 'created_by = (SELECT auth.uid()) AND '
           ELSE '' END);
    -- Links and tags can be undone by Editors; whole records only by Owners.
    EXECUTE format('CREATE POLICY "Remove" ON public.%I FOR DELETE TO authenticated USING (family_id IN (SELECT public.accessible_family_ids(%L)))', target,
      CASE WHEN target IN ('clan_surname_variants', 'person_clan_affiliations', 'person_cultural_affiliations', 'unions', 'union_partners',
             'parent_child_links', 'media_person_tags', 'oral_history_persons', 'timeline_event_persons') THEN 'editor' ELSE 'owner' END);
  END LOOP;
END $$;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.profiles TO authenticated;
CREATE POLICY "Relatives read shared profiles" ON public.profiles FOR SELECT TO authenticated USING (public.can_view_family_profile(id));
CREATE POLICY "People create their own profile" ON public.profiles FOR INSERT TO authenticated WITH CHECK (id = (SELECT auth.uid()));
CREATE POLICY "People update their own profile" ON public.profiles FOR UPDATE TO authenticated USING (id = (SELECT auth.uid())) WITH CHECK (id = (SELECT auth.uid()));
CREATE POLICY "People delete their own profile" ON public.profiles FOR DELETE TO authenticated USING (id = (SELECT auth.uid()));

-- Families are created only through create_family_space, which also makes the creator its Owner.
GRANT SELECT, UPDATE, DELETE ON public.families TO authenticated;
CREATE POLICY "Relatives read families" ON public.families FOR SELECT TO authenticated USING (id IN (SELECT public.accessible_family_ids('viewer')));
CREATE POLICY "Owners update families" ON public.families FOR UPDATE TO authenticated
  USING (id IN (SELECT public.accessible_family_ids('owner'))) WITH CHECK (id IN (SELECT public.accessible_family_ids('owner')));
CREATE POLICY "Owners delete families" ON public.families FOR DELETE TO authenticated USING (id IN (SELECT public.accessible_family_ids('owner')));

GRANT SELECT, INSERT, UPDATE, DELETE ON public.family_roles TO authenticated;
CREATE POLICY "Relatives read collaborators" ON public.family_roles FOR SELECT TO authenticated USING (family_id IN (SELECT public.accessible_family_ids('viewer')));
CREATE POLICY "Owners add collaborators" ON public.family_roles FOR INSERT TO authenticated
  WITH CHECK (role IN ('editor', 'viewer') AND family_id IN (SELECT public.accessible_family_ids('owner')));
CREATE POLICY "Owners change other collaborators" ON public.family_roles FOR UPDATE TO authenticated
  USING (user_id <> (SELECT auth.uid()) AND family_id IN (SELECT public.accessible_family_ids('owner')))
  WITH CHECK (user_id <> (SELECT auth.uid()) AND family_id IN (SELECT public.accessible_family_ids('owner')));
CREATE POLICY "Owners remove other collaborators" ON public.family_roles FOR DELETE TO authenticated
  USING (user_id <> (SELECT auth.uid()) AND family_id IN (SELECT public.accessible_family_ids('owner')));

GRANT SELECT, INSERT, UPDATE, DELETE ON public.family_invites TO authenticated;
CREATE POLICY "Owners read invitations" ON public.family_invites FOR SELECT TO authenticated USING (family_id IN (SELECT public.accessible_family_ids('owner')));
CREATE POLICY "Owners create invitations" ON public.family_invites FOR INSERT TO authenticated
  WITH CHECK (created_by = (SELECT auth.uid()) AND family_id IN (SELECT public.accessible_family_ids('owner')));
CREATE POLICY "Owners update invitations" ON public.family_invites FOR UPDATE TO authenticated
  USING (family_id IN (SELECT public.accessible_family_ids('owner'))) WITH CHECK (family_id IN (SELECT public.accessible_family_ids('owner')));
CREATE POLICY "Owners delete invitations" ON public.family_invites FOR DELETE TO authenticated USING (family_id IN (SELECT public.accessible_family_ids('owner')));

-- Both logs are written by the platform only, so nobody can add or rewrite an entry.
GRANT SELECT ON public.ai_generation_logs, public.audit_logs TO authenticated;
CREATE POLICY "Owners and editors read" ON public.ai_generation_logs FOR SELECT TO authenticated USING (family_id IN (SELECT public.accessible_family_ids('editor')));
CREATE POLICY "Owners read" ON public.audit_logs FOR SELECT TO authenticated USING (family_id IN (SELECT public.accessible_family_ids('owner')));

DROP POLICY "Family collaborators view heritage media files" ON storage.objects;
CREATE POLICY "Family collaborators view heritage media files" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'heritage-media' AND (
    public.has_family_access(public.storage_path_family_id(name), 'viewer')
    OR public.can_view_family_profile(public.storage_path_profile_id(name))));
DROP POLICY "Family editors upload heritage media files" ON storage.objects;
CREATE POLICY "Family editors upload heritage media files" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'heritage-media' AND (
    public.has_family_access(public.storage_path_family_id(name), 'editor')
    OR public.storage_path_profile_id(name) = (SELECT auth.uid())));
DROP POLICY "Owners delete any and editors delete own heritage media files" ON storage.objects;
CREATE POLICY "Owners delete any and editors delete own heritage media files" ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'heritage-media' AND (
    public.has_family_access(public.storage_path_family_id(name), 'owner')
    OR (owner = (SELECT auth.uid()) AND public.has_family_access(public.storage_path_family_id(name), 'editor'))
    OR public.storage_path_profile_id(name) = (SELECT auth.uid())));

-- 9. Functions the app calls -------------------------------------------------------

CREATE OR REPLACE FUNCTION public.create_profile_for_new_user()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, display_name)
  VALUES (NEW.id, COALESCE(NULLIF(NEW.raw_user_meta_data ->> 'full_name', ''), NULLIF(NEW.raw_user_meta_data ->> 'name', ''), split_part(COALESCE(NEW.email, ''), '@', 1), ''))
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

-- Called at sign-in: adds the caller's profile when it is missing and never changes an existing one.
CREATE FUNCTION public.ensure_own_profile()
RETURNS void
LANGUAGE sql SECURITY DEFINER
SET search_path = public
AS $$
  INSERT INTO public.profiles (id, display_name)
  SELECT u.id, COALESCE(NULLIF(u.raw_user_meta_data ->> 'full_name', ''), NULLIF(u.raw_user_meta_data ->> 'name', ''), split_part(COALESCE(u.email, ''), '@', 1), '')
    FROM auth.users AS u WHERE u.id = auth.uid()
  ON CONFLICT (id) DO NOTHING
$$;

CREATE OR REPLACE FUNCTION public.accept_family_invite(invite_token uuid)
RETURNS TABLE (family_id uuid, role text)
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
#variable_conflict use_column
DECLARE
  current_family_id uuid;
  invited_role text;
  required_email text;
  current_user_id uuid := auth.uid();
  current_email text := lower(COALESCE(auth.jwt() ->> 'email', ''));
BEGIN
  IF current_user_id IS NULL THEN
    RAISE EXCEPTION 'A signed-in account is required to accept an invitation';
  END IF;

  SELECT fi.family_id, fi.role, lower(COALESCE(fi.invited_email, ''))
    INTO current_family_id, invited_role, required_email
    FROM public.family_invites AS fi
   WHERE fi.token = invite_token
     AND fi.accepted_at IS NULL
     AND fi.expires_at > now()
   FOR UPDATE;

  IF current_family_id IS NULL THEN
    RAISE EXCEPTION 'This invitation is invalid, expired, or already used';
  END IF;
  IF required_email <> '' AND required_email <> current_email THEN
    RAISE EXCEPTION 'This invitation was created for a different email address';
  END IF;

  PERFORM public.ensure_own_profile();
  INSERT INTO public.family_roles AS fr (family_id, user_id, role)
  VALUES (current_family_id, current_user_id, invited_role)
  ON CONFLICT ON CONSTRAINT family_roles_family_id_user_id_key DO NOTHING;

  UPDATE public.family_invites AS fi
     SET accepted_at = now(), accepted_by = current_user_id
   WHERE fi.token = invite_token AND fi.accepted_at IS NULL;

  RETURN QUERY SELECT current_family_id, invited_role;
END;
$$;

CREATE FUNCTION public.create_family_space(
  p_surname text,
  p_self_name text,
  p_motto text DEFAULT '',
  p_description text DEFAULT '',
  p_country_code text DEFAULT 'ZA',
  p_birth_date date DEFAULT NULL,
  p_birth_place text DEFAULT ''
)
RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  current_user_id uuid := auth.uid();
  new_family_id uuid;
BEGIN
  IF current_user_id IS NULL THEN
    RAISE EXCEPTION 'A signed-in account is required to create a family' USING ERRCODE = '42501';
  END IF;
  IF btrim(COALESCE(p_surname, '')) = '' OR btrim(COALESCE(p_self_name, '')) = '' THEN
    RAISE EXCEPTION 'A family name and your own name are required' USING ERRCODE = '22023';
  END IF;

  PERFORM public.ensure_own_profile();
  INSERT INTO public.families (created_by, surname, motto, description, country_code)
  VALUES (current_user_id, btrim(p_surname), btrim(COALESCE(p_motto, '')), btrim(COALESCE(p_description, '')), COALESCE(p_country_code, 'ZA'))
  RETURNING id INTO new_family_id;

  INSERT INTO public.family_roles (family_id, user_id, role) VALUES (new_family_id, current_user_id, 'owner');

  INSERT INTO public.persons (family_id, full_name, surname, birth_year, birth_month, birth_day, birth_place)
  VALUES (new_family_id, btrim(p_self_name), btrim(p_surname),
    extract(year FROM p_birth_date), extract(month FROM p_birth_date), extract(day FROM p_birth_date), btrim(COALESCE(p_birth_place, '')));

  RETURN new_family_id;
END;
$$;

-- The functions below run with the caller's own access: the policies above decide. Each
-- saves a record and its links together, so neither can exist without the other.

-- Adds a person, or changes only the fields given in p_person. The clan and cultural group
-- shown in the form are the person's first ones; any others are left alone.
CREATE FUNCTION public.save_person(
  p_family_id uuid,
  p_person jsonb,
  p_person_id uuid DEFAULT NULL,
  p_clan_name text DEFAULT '',
  p_clan_affiliation_type text DEFAULT NULL,
  p_cultural_label text DEFAULT '',
  p_cultural_language text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  person public.persons;
  saved_id uuid;
  clan_label text := btrim(COALESCE(p_clan_name, ''));
  cultural text := btrim(COALESCE(p_cultural_label, ''));
  clan_id uuid;
  shown_id uuid;
BEGIN
  IF p_person_id IS NULL THEN
    person := jsonb_populate_record(jsonb_populate_record(NULL::public.persons, '{"surname":"","maiden_surname":"","praise_name":"","gender":"unspecified","is_living":true,"birth_place":"","resting_place":"","biography":""}'::jsonb), p_person);
    INSERT INTO public.persons (family_id, full_name, surname, maiden_surname, praise_name, gender, is_living, minor_override, country_code,
      birth_year, birth_month, birth_day, birth_precision_code, death_year, death_month, death_day, death_precision_code,
      birth_place, resting_place, biography, avatar_storage_path)
    VALUES (p_family_id, person.full_name, person.surname, person.maiden_surname, person.praise_name, person.gender, person.is_living, person.minor_override, person.country_code,
      person.birth_year, person.birth_month, person.birth_day, person.birth_precision_code, person.death_year, person.death_month, person.death_day, person.death_precision_code,
      person.birth_place, person.resting_place, person.biography, person.avatar_storage_path)
    RETURNING id INTO saved_id;
  ELSE
    SELECT * INTO person FROM public.persons WHERE id = p_person_id AND family_id = p_family_id;
    person := jsonb_populate_record(person, p_person);
    UPDATE public.persons SET full_name = person.full_name, surname = person.surname, maiden_surname = person.maiden_surname,
      praise_name = person.praise_name, gender = person.gender, is_living = person.is_living, minor_override = person.minor_override,
      country_code = person.country_code, birth_year = person.birth_year, birth_month = person.birth_month, birth_day = person.birth_day,
      birth_precision_code = person.birth_precision_code, death_year = person.death_year, death_month = person.death_month,
      death_day = person.death_day, death_precision_code = person.death_precision_code, birth_place = person.birth_place,
      resting_place = person.resting_place, biography = person.biography, avatar_storage_path = person.avatar_storage_path
    WHERE id = p_person_id AND family_id = p_family_id
    RETURNING id INTO saved_id;
    IF saved_id IS NULL THEN
      RAISE EXCEPTION 'This person was not saved' USING ERRCODE = '42501';
    END IF;
  END IF;

  SELECT id INTO shown_id FROM public.person_clan_affiliations WHERE person_id = saved_id ORDER BY created_at, id LIMIT 1;
  IF clan_label = '' THEN
    DELETE FROM public.person_clan_affiliations WHERE id = shown_id;
  ELSE
    SELECT id INTO clan_id FROM public.clan_profiles
     WHERE family_id = p_family_id AND lower(btrim(clan_name)) = lower(clan_label) ORDER BY created_at, id LIMIT 1;
    IF clan_id IS NULL THEN
      INSERT INTO public.clan_profiles (family_id, clan_name) VALUES (p_family_id, clan_label) RETURNING id INTO clan_id;
    END IF;
    IF shown_id IS NULL THEN
      INSERT INTO public.person_clan_affiliations (family_id, person_id, clan_profile_id, affiliation_type_code)
      VALUES (p_family_id, saved_id, clan_id, p_clan_affiliation_type);
    ELSIF EXISTS (SELECT 1 FROM public.person_clan_affiliations WHERE person_id = saved_id AND id <> shown_id
        AND clan_profile_id = clan_id AND affiliation_type_code IS NOT DISTINCT FROM p_clan_affiliation_type) THEN
      DELETE FROM public.person_clan_affiliations WHERE id = shown_id;
    ELSE
      UPDATE public.person_clan_affiliations SET clan_profile_id = clan_id, affiliation_type_code = p_clan_affiliation_type WHERE id = shown_id;
    END IF;
  END IF;

  SELECT id INTO shown_id FROM public.person_cultural_affiliations WHERE person_id = saved_id ORDER BY created_at, id LIMIT 1;
  IF cultural = '' THEN
    DELETE FROM public.person_cultural_affiliations WHERE id = shown_id;
  ELSIF shown_id IS NULL THEN
    INSERT INTO public.person_cultural_affiliations (family_id, person_id, affiliation_label, language_code)
    VALUES (p_family_id, saved_id, cultural, p_cultural_language);
  ELSIF EXISTS (SELECT 1 FROM public.person_cultural_affiliations WHERE person_id = saved_id AND id <> shown_id AND affiliation_label = cultural) THEN
    DELETE FROM public.person_cultural_affiliations WHERE id = shown_id;
  ELSE
    UPDATE public.person_cultural_affiliations SET affiliation_label = cultural, language_code = p_cultural_language WHERE id = shown_id;
  END IF;

  RETURN saved_id;
END;
$$;

CREATE FUNCTION public.create_union(
  p_family_id uuid,
  p_first_person_id uuid,
  p_second_person_id uuid,
  p_union_type text DEFAULT NULL,
  p_status text DEFAULT 'current',
  p_certainty text DEFAULT 'confirmed',
  p_notes text DEFAULT ''
)
RETURNS uuid
LANGUAGE plpgsql SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  new_union_id uuid;
BEGIN
  IF p_first_person_id = p_second_person_id THEN
    RAISE EXCEPTION 'Choose two different family members.' USING ERRCODE = '23514';
  END IF;
  INSERT INTO public.unions (family_id, union_type_code, status_code, certainty_code, notes)
  VALUES (p_family_id, p_union_type, p_status, p_certainty, COALESCE(p_notes, ''))
  RETURNING id INTO new_union_id;
  INSERT INTO public.union_partners (family_id, union_id, person_id)
  VALUES (p_family_id, new_union_id, p_first_person_id), (p_family_id, new_union_id, p_second_person_id);
  RETURN new_union_id;
END;
$$;

-- An audio file also gets its oral history entry.
CREATE FUNCTION public.save_memory(
  p_family_id uuid,
  p_media_type text,
  p_storage_path text,
  p_title text,
  p_mime_type text,
  p_file_size_bytes bigint,
  p_caption text DEFAULT '',
  p_person_id uuid DEFAULT NULL,
  p_album_id uuid DEFAULT NULL,
  p_event_date date DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  new_media_id uuid;
  new_history_id uuid;
BEGIN
  INSERT INTO public.media (family_id, album_id, media_type, mime_type, file_size_bytes, web_storage_path, caption, event_year, event_month, event_day, uploaded_by)
  VALUES (p_family_id, p_album_id, p_media_type, p_mime_type, p_file_size_bytes, p_storage_path, COALESCE(NULLIF(btrim(p_caption), ''), p_title),
    extract(year FROM p_event_date), extract(month FROM p_event_date), extract(day FROM p_event_date), auth.uid())
  RETURNING id INTO new_media_id;
  IF p_person_id IS NOT NULL THEN
    INSERT INTO public.media_person_tags (family_id, media_id, person_id) VALUES (p_family_id, new_media_id, p_person_id);
  END IF;
  IF p_media_type = 'audio' THEN
    INSERT INTO public.oral_histories (family_id, media_id, title, summary, era_year, era_month, era_day, created_by)
    VALUES (p_family_id, new_media_id, p_title, btrim(COALESCE(p_caption, '')),
      extract(year FROM p_event_date), extract(month FROM p_event_date), extract(day FROM p_event_date), auth.uid())
    RETURNING id INTO new_history_id;
    IF p_person_id IS NOT NULL THEN
      INSERT INTO public.oral_history_persons (family_id, oral_history_id, person_id) VALUES (p_family_id, new_history_id, p_person_id);
    END IF;
  END IF;
  RETURN new_media_id;
END;
$$;

CREATE FUNCTION public.save_timeline_event(
  p_family_id uuid,
  p_title text,
  p_event_type text,
  p_event_date date,
  p_description text DEFAULT '',
  p_location text DEFAULT '',
  p_person_id uuid DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  new_event_id uuid;
BEGIN
  INSERT INTO public.timeline_events (family_id, title, event_type, description, location, event_year, event_month, event_day, created_by)
  VALUES (p_family_id, p_title, p_event_type, COALESCE(p_description, ''), COALESCE(p_location, ''),
    extract(year FROM p_event_date), extract(month FROM p_event_date), extract(day FROM p_event_date), auth.uid())
  RETURNING id INTO new_event_id;
  IF p_person_id IS NOT NULL THEN
    INSERT INTO public.timeline_event_persons (family_id, timeline_event_id, person_id) VALUES (p_family_id, new_event_id, p_person_id);
  END IF;
  RETURN new_event_id;
END;
$$;

-- Whether a person is, or might still be, a minor. When the date is vague the latest
-- possible birthday counts, and a living person with no birth year counts as a minor
-- unless minor_override says otherwise. No row (unknown or not visible) gives NULL.
CREATE FUNCTION public.is_person_minor(p_person_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY INVOKER
SET search_path = public
AS $$
  SELECT CASE
    WHEN NOT p.is_living OR p.death_year IS NOT NULL THEN false
    WHEN p.minor_override IS NOT NULL THEN p.minor_override
    WHEN p.birth_year IS NULL THEN true
    ELSE (
      CASE
        WHEN p.birth_precision_code = 'circa' THEN make_date(p.birth_year + 5, 12, 31)
        WHEN p.birth_precision_code = 'decade' THEN make_date((p.birth_year / 10) * 10 + 9, 12, 31)
        WHEN p.birth_month IS NULL THEN make_date(p.birth_year, 12, 31)
        WHEN p.birth_day IS NULL THEN (make_date(p.birth_year, p.birth_month, 1) + interval '1 month - 1 day')::date
        ELSE make_date(p.birth_year, p.birth_month, p.birth_day)
      END + make_interval(years => j.minor_age_threshold)
    )::date > CURRENT_DATE
  END
  FROM public.persons AS p
  JOIN public.families AS f ON f.id = p.family_id
  JOIN public.jurisdictions AS j ON j.country_code = COALESCE(p.country_code, f.country_code)
  WHERE p.id = p_person_id
$$;

REVOKE EXECUTE ON FUNCTION
  public.ensure_own_profile(),
  public.create_family_space(text, text, text, text, text, date, text),
  public.save_person(uuid, jsonb, uuid, text, text, text, text),
  public.create_union(uuid, uuid, uuid, text, text, text, text),
  public.save_memory(uuid, text, text, text, text, bigint, text, uuid, uuid, date),
  public.save_timeline_event(uuid, text, text, date, text, text, uuid),
  public.is_person_minor(uuid)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION
  public.ensure_own_profile(),
  public.create_family_space(text, text, text, text, text, date, text),
  public.save_person(uuid, jsonb, uuid, text, text, text, text),
  public.create_union(uuid, uuid, uuid, text, text, text, text),
  public.save_memory(uuid, text, text, text, text, bigint, text, uuid, uuid, date),
  public.save_timeline_event(uuid, text, text, date, text, text, uuid),
  public.is_person_minor(uuid)
  TO authenticated, service_role;
