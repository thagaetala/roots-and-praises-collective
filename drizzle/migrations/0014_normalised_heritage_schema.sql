-- Heritage Roots: normalised schema (BCNF/4NF).
-- Built beside the first-generation columns so the published app keeps working until the
-- updated one replaces it. Existing records are copied into the new shape and stay where they
-- are. Everything the new app no longer uses is marked DEPRECATED at the end, together with the
-- bridge_* triggers that carry the published app's saves across; all of it can then be dropped.

CREATE EXTENSION IF NOT EXISTS pg_trgm WITH SCHEMA extensions;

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

ALTER TABLE public.profiles ADD COLUMN avatar_storage_path text;

ALTER TABLE public.families
  ADD COLUMN country_code text NOT NULL DEFAULT 'ZA' REFERENCES public.jurisdictions(country_code),
  ADD COLUMN cover_storage_path text;

ALTER TABLE public.family_roles ADD CONSTRAINT family_roles_family_id_id_key UNIQUE (family_id, id);

ALTER TABLE public.family_invites
  ADD CONSTRAINT family_invites_family_id_id_key UNIQUE (family_id, id),
  ADD CONSTRAINT family_invites_accepted_by_fkey FOREIGN KEY (accepted_by) REFERENCES public.profiles(id) ON DELETE SET NULL NOT VALID;

ALTER TABLE public.clan_profiles
  ADD COLUMN clan_branch text NOT NULL DEFAULT '',
  ADD COLUMN totem text NOT NULL DEFAULT '',
  ADD COLUMN ancestral_village text NOT NULL DEFAULT '',
  ADD COLUMN province text NOT NULL DEFAULT '',
  ADD COLUMN traditional_leadership text NOT NULL DEFAULT '',
  ADD COLUMN language_code text REFERENCES public.languages(code),
  ADD COLUMN origin_story text NOT NULL DEFAULT '',
  ADD CONSTRAINT clan_profiles_family_id_id_key UNIQUE (family_id, id);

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

ALTER TABLE public.persons
  ADD COLUMN maiden_surname text NOT NULL DEFAULT '',
  ADD COLUMN is_living boolean NOT NULL DEFAULT true,
  ADD COLUMN minor_override boolean DEFAULT NULL,
  ADD COLUMN country_code text REFERENCES public.jurisdictions(country_code),
  ADD COLUMN birth_year smallint CHECK (birth_year BETWEEN 1 AND 9999),
  ADD COLUMN birth_month smallint CHECK (birth_month BETWEEN 1 AND 12),
  ADD COLUMN birth_day smallint CHECK (birth_day BETWEEN 1 AND 31),
  ADD COLUMN birth_precision_code text NOT NULL DEFAULT 'unknown' REFERENCES public.date_precisions(code),
  ADD COLUMN birth_sort_date date,
  ADD COLUMN death_year smallint CHECK (death_year BETWEEN 1 AND 9999),
  ADD COLUMN death_month smallint CHECK (death_month BETWEEN 1 AND 12),
  ADD COLUMN death_day smallint CHECK (death_day BETWEEN 1 AND 31),
  ADD COLUMN death_precision_code text NOT NULL DEFAULT 'unknown' REFERENCES public.date_precisions(code),
  ADD COLUMN death_sort_date date,
  ADD COLUMN birth_place text NOT NULL DEFAULT '',
  ADD COLUMN resting_place text NOT NULL DEFAULT '',
  ADD COLUMN avatar_storage_path text,
  ADD CONSTRAINT persons_family_id_id_key UNIQUE (family_id, id),
  ADD CONSTRAINT persons_living_has_no_death_date CHECK (NOT (is_living = true AND (death_year IS NOT NULL OR death_month IS NOT NULL OR death_day IS NOT NULL))),
  ADD CONSTRAINT persons_birth_parts CHECK ((birth_month IS NULL OR birth_year IS NOT NULL) AND (birth_day IS NULL OR birth_month IS NOT NULL)),
  ADD CONSTRAINT persons_death_parts CHECK ((death_month IS NULL OR death_year IS NOT NULL) AND (death_day IS NULL OR death_month IS NOT NULL));
ALTER TABLE public.persons ALTER COLUMN gender SET DEFAULT 'unspecified';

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

ALTER TABLE public.albums ADD CONSTRAINT albums_family_id_id_key UNIQUE (family_id, id);

-- The old single-column links are replaced by ones that also check the family.
ALTER TABLE public.media DROP CONSTRAINT media_album_id_fkey;
ALTER TABLE public.media
  ADD COLUMN mime_type text NOT NULL DEFAULT 'application/octet-stream',
  ADD COLUMN file_size_bytes bigint CHECK (file_size_bytes >= 0),
  ADD COLUMN thumb_storage_path text,
  ADD COLUMN web_storage_path text,
  ADD COLUMN event_year smallint CHECK (event_year BETWEEN 1 AND 9999),
  ADD COLUMN event_month smallint CHECK (event_month BETWEEN 1 AND 12),
  ADD COLUMN event_day smallint CHECK (event_day BETWEEN 1 AND 31),
  ADD COLUMN date_precision_code text NOT NULL DEFAULT 'unknown' REFERENCES public.date_precisions(code),
  ADD COLUMN sort_date date,
  ADD COLUMN uploaded_by uuid REFERENCES public.profiles(id),
  ADD COLUMN updated_at timestamptz NOT NULL DEFAULT now(),
  ADD CONSTRAINT media_family_id_id_key UNIQUE (family_id, id),
  ADD CONSTRAINT media_date_parts CHECK ((event_month IS NULL OR event_year IS NOT NULL) AND (event_day IS NULL OR event_month IS NOT NULL)),
  ADD CONSTRAINT media_album_fkey FOREIGN KEY (family_id, album_id) REFERENCES public.albums(family_id, id) ON DELETE SET NULL (album_id);

CREATE TABLE public.media_person_tags (
  family_id uuid NOT NULL REFERENCES public.families(id) ON DELETE CASCADE,
  media_id uuid NOT NULL,
  person_id uuid NOT NULL,
  PRIMARY KEY (media_id, person_id),
  FOREIGN KEY (family_id, media_id) REFERENCES public.media(family_id, id) ON DELETE CASCADE,
  FOREIGN KEY (family_id, person_id) REFERENCES public.persons(family_id, id) ON DELETE CASCADE
);

ALTER TABLE public.praise_poetry
  ADD COLUMN clan_profile_id uuid,
  ADD COLUMN vernacular_text text NOT NULL DEFAULT '',
  ADD COLUMN translation_text text NOT NULL DEFAULT '',
  ADD COLUMN language_code text REFERENCES public.languages(code),
  ADD COLUMN audio_media_id uuid,
  ADD COLUMN reciter_person_id uuid,
  ADD COLUMN reciter_label text,
  ADD COLUMN source_type_code text NOT NULL DEFAULT 'family_memory' REFERENCES public.source_types(code),
  ADD CONSTRAINT praise_poetry_family_id_id_key UNIQUE (family_id, id),
  ADD CONSTRAINT praise_poetry_one_reciter CHECK (NOT (reciter_person_id IS NOT NULL AND reciter_label IS NOT NULL)),
  ADD CONSTRAINT praise_poetry_clan_fkey FOREIGN KEY (family_id, clan_profile_id) REFERENCES public.clan_profiles(family_id, id) ON DELETE SET NULL (clan_profile_id),
  ADD CONSTRAINT praise_poetry_audio_fkey FOREIGN KEY (family_id, audio_media_id) REFERENCES public.media(family_id, id) ON DELETE SET NULL (audio_media_id),
  ADD CONSTRAINT praise_poetry_reciter_fkey FOREIGN KEY (family_id, reciter_person_id) REFERENCES public.persons(family_id, id) ON DELETE SET NULL (reciter_person_id);

ALTER TABLE public.oral_histories DROP CONSTRAINT oral_histories_media_id_fkey;
ALTER TABLE public.oral_histories
  ADD COLUMN storyteller_person_id uuid,
  ADD COLUMN summary text NOT NULL DEFAULT '',
  ADD COLUMN transcript text NOT NULL DEFAULT '',
  ADD COLUMN language_code text REFERENCES public.languages(code),
  ADD COLUMN source_type_code text NOT NULL DEFAULT 'family_memory' REFERENCES public.source_types(code),
  ADD COLUMN recorded_location text NOT NULL DEFAULT '',
  ADD COLUMN era_year smallint CHECK (era_year BETWEEN 1 AND 9999),
  ADD COLUMN era_month smallint CHECK (era_month BETWEEN 1 AND 12),
  ADD COLUMN era_day smallint CHECK (era_day BETWEEN 1 AND 31),
  ADD COLUMN date_precision_code text NOT NULL DEFAULT 'unknown' REFERENCES public.date_precisions(code),
  ADD COLUMN sort_date date,
  ADD COLUMN created_by uuid REFERENCES public.profiles(id),
  ADD CONSTRAINT oral_histories_family_id_id_key UNIQUE (family_id, id),
  ADD CONSTRAINT oral_histories_media_id_key UNIQUE (media_id),
  ADD CONSTRAINT oral_histories_date_parts CHECK ((era_month IS NULL OR era_year IS NOT NULL) AND (era_day IS NULL OR era_month IS NOT NULL)),
  ADD CONSTRAINT oral_histories_media_fkey FOREIGN KEY (family_id, media_id) REFERENCES public.media(family_id, id) ON DELETE SET NULL (media_id),
  ADD CONSTRAINT oral_histories_storyteller_fkey FOREIGN KEY (family_id, storyteller_person_id) REFERENCES public.persons(family_id, id) ON DELETE SET NULL (storyteller_person_id);

CREATE TABLE public.oral_history_persons (
  family_id uuid NOT NULL REFERENCES public.families(id) ON DELETE CASCADE,
  oral_history_id uuid NOT NULL,
  person_id uuid NOT NULL,
  PRIMARY KEY (oral_history_id, person_id),
  FOREIGN KEY (family_id, oral_history_id) REFERENCES public.oral_histories(family_id, id) ON DELETE CASCADE,
  FOREIGN KEY (family_id, person_id) REFERENCES public.persons(family_id, id) ON DELETE CASCADE
);

ALTER TABLE public.timeline_events
  ADD COLUMN event_year smallint CHECK (event_year BETWEEN 1 AND 9999),
  ADD COLUMN event_month smallint CHECK (event_month BETWEEN 1 AND 12),
  ADD COLUMN event_day smallint CHECK (event_day BETWEEN 1 AND 31),
  ADD COLUMN date_precision_code text NOT NULL DEFAULT 'unknown' REFERENCES public.date_precisions(code),
  ADD COLUMN sort_date date,
  ADD COLUMN source_type_code text NOT NULL DEFAULT 'family_memory' REFERENCES public.source_types(code),
  ADD COLUMN media_id uuid,
  ADD COLUMN oral_history_id uuid,
  ADD CONSTRAINT timeline_events_family_id_id_key UNIQUE (family_id, id),
  ADD CONSTRAINT timeline_events_one_source_record CHECK (NOT (media_id IS NOT NULL AND oral_history_id IS NOT NULL)),
  ADD CONSTRAINT timeline_events_date_parts CHECK ((event_month IS NULL OR event_year IS NOT NULL) AND (event_day IS NULL OR event_month IS NOT NULL)),
  ADD CONSTRAINT timeline_events_media_fkey FOREIGN KEY (family_id, media_id) REFERENCES public.media(family_id, id) ON DELETE SET NULL (media_id),
  ADD CONSTRAINT timeline_events_oral_history_fkey FOREIGN KEY (family_id, oral_history_id) REFERENCES public.oral_histories(family_id, id) ON DELETE SET NULL (oral_history_id);

CREATE TABLE public.timeline_event_persons (
  family_id uuid NOT NULL REFERENCES public.families(id) ON DELETE CASCADE,
  timeline_event_id uuid NOT NULL,
  person_id uuid NOT NULL,
  PRIMARY KEY (timeline_event_id, person_id),
  FOREIGN KEY (family_id, timeline_event_id) REFERENCES public.timeline_events(family_id, id) ON DELETE CASCADE,
  FOREIGN KEY (family_id, person_id) REFERENCES public.persons(family_id, id) ON DELETE CASCADE
);

-- Every story the app has saved so far was written by AI, so that is the default for now.
ALTER TABLE public.family_stories
  ADD COLUMN story_origin_code text NOT NULL DEFAULT 'ai_draft' REFERENCES public.story_origins(code),
  ADD CONSTRAINT family_stories_family_id_id_key UNIQUE (family_id, id);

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

DROP INDEX public.persons_family_id_idx, public.clan_profiles_family_id_idx, public.praise_poetry_family_id_idx, public.albums_family_id_idx,
  public.media_family_id_idx, public.media_album_id_idx, public.oral_histories_family_id_idx, public.oral_histories_media_id_idx;
CREATE INDEX family_invites_family_created_idx ON public.family_invites (family_id, created_at DESC);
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
CREATE INDEX media_family_sort_idx ON public.media (family_id, sort_date DESC, id DESC);
CREATE INDEX media_album_idx ON public.media (family_id, album_id);
CREATE INDEX media_uploaded_by_idx ON public.media (uploaded_by);
CREATE INDEX media_person_tags_media_idx ON public.media_person_tags (family_id, media_id);
CREATE INDEX media_person_tags_person_idx ON public.media_person_tags (family_id, person_id);
CREATE INDEX praise_poetry_clan_idx ON public.praise_poetry (family_id, clan_profile_id);
CREATE INDEX praise_poetry_audio_idx ON public.praise_poetry (family_id, audio_media_id);
CREATE INDEX praise_poetry_reciter_idx ON public.praise_poetry (family_id, reciter_person_id);
CREATE INDEX oral_histories_family_sort_idx ON public.oral_histories (family_id, sort_date DESC, id DESC);
CREATE INDEX oral_histories_media_idx ON public.oral_histories (family_id, media_id);
CREATE INDEX oral_histories_storyteller_idx ON public.oral_histories (family_id, storyteller_person_id);
CREATE INDEX oral_histories_created_by_idx ON public.oral_histories (created_by);
CREATE INDEX oral_history_persons_history_idx ON public.oral_history_persons (family_id, oral_history_id);
CREATE INDEX oral_history_persons_person_idx ON public.oral_history_persons (family_id, person_id);
CREATE INDEX timeline_events_family_sort_idx ON public.timeline_events (family_id, sort_date DESC, id DESC);
CREATE INDEX timeline_events_media_idx ON public.timeline_events (family_id, media_id);
CREATE INDEX timeline_events_oral_history_idx ON public.timeline_events (family_id, oral_history_id);
CREATE INDEX timeline_event_persons_event_idx ON public.timeline_event_persons (family_id, timeline_event_id);
CREATE INDEX timeline_event_persons_person_idx ON public.timeline_event_persons (family_id, person_id);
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
    NEW.contributor_id := OLD.contributor_id;
  ELSIF TG_ARGV[0] = 'oral_histories' THEN
    NEW.created_by := OLD.created_by;
    NEW.contributor_id := OLD.contributor_id;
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

CREATE FUNCTION public.prevent_ancestry_loop()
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
  public.set_era_sort_date(), public.prevent_ancestry_loop(), public.remove_empty_union(), public.record_audit_log()
  FROM PUBLIC, anon, authenticated;

CREATE TRIGGER set_sort_dates BEFORE INSERT OR UPDATE ON public.persons FOR EACH ROW EXECUTE FUNCTION public.set_person_sort_dates();
CREATE TRIGGER set_sort_date BEFORE INSERT OR UPDATE ON public.media FOR EACH ROW EXECUTE FUNCTION public.set_event_sort_date();
CREATE TRIGGER set_sort_date BEFORE INSERT OR UPDATE ON public.timeline_events FOR EACH ROW EXECUTE FUNCTION public.set_event_sort_date();
CREATE TRIGGER set_sort_date BEFORE INSERT OR UPDATE ON public.oral_histories FOR EACH ROW EXECUTE FUNCTION public.set_era_sort_date();
CREATE TRIGGER prevent_ancestry_loop BEFORE INSERT OR UPDATE ON public.parent_child_links
  FOR EACH ROW EXECUTE FUNCTION public.prevent_ancestry_loop();


-- 7. Copy the existing records -----------------------------------------------------

-- Any account that never got a profile gets one now.
INSERT INTO public.profiles (id, display_name)
  SELECT u.id, COALESCE(NULLIF(u.raw_user_meta_data ->> 'full_name', ''), NULLIF(u.raw_user_meta_data ->> 'name', ''), split_part(COALESCE(u.email, ''), '@', 1), '')
    FROM auth.users AS u
  ON CONFLICT (id) DO NOTHING;
-- Creators used to have access without a role; give any who relied on that a real one.
INSERT INTO public.family_roles (family_id, user_id, role)
  SELECT id, created_by, 'owner' FROM public.families ON CONFLICT (family_id, user_id) DO NOTHING;

UPDATE public.families SET cover_storage_path = cover_image_url WHERE cover_image_url IS NOT NULL;

-- The groups the app has offered so far, with the language usually spoken in each.
CREATE FUNCTION public.bridge_cultural_group(ethnic_group text, OUT label text, OUT language_code text)
LANGUAGE sql IMMUTABLE
SET search_path = public
AS $$
  SELECT g.label, g.code FROM (VALUES
    ('pedi', 'Pedi / Sepedi', 'nso'), ('tswana', 'Tswana', 'tn'), ('zulu', 'Zulu', 'zu'), ('xhosa', 'Xhosa', 'xh'), ('venda', 'Venda', 've'),
    ('tsonga', 'Tsonga', 'ts'), ('sotho', 'Sotho', 'st'), ('ndebele', 'Ndebele', 'nr'), ('swati', 'Swati', 'ss')) AS g(name, label, code)
  WHERE g.name = ethnic_group
$$;

UPDATE public.clan_profiles SET origin_story = clan_description, language_code = (public.bridge_cultural_group(ethnic_group)).language_code;

UPDATE public.persons SET
  is_living = death_date IS NULL,
  birth_year = extract(year FROM birth_date), birth_month = extract(month FROM birth_date), birth_day = extract(day FROM birth_date),
  death_year = extract(year FROM death_date), death_month = extract(month FROM death_date), death_day = extract(day FROM death_date),
  birth_place = concat_ws(', ', NULLIF(btrim(home_village), ''), NULLIF(btrim(town_city), ''), NULLIF(btrim(province), '')),
  biography = concat_ws(E'\n\n', NULLIF(biography, ''), NULLIF(clan_description, '')),
  avatar_storage_path = profile_photo_url;

-- A clan written on a person becomes a clan of that family, once per name.
INSERT INTO public.clan_profiles (family_id, clan_name)
  SELECT DISTINCT ON (p.family_id, lower(btrim(p.clan_name))) p.family_id, btrim(p.clan_name)
    FROM public.persons AS p
   WHERE btrim(p.clan_name) <> ''
     AND NOT EXISTS (SELECT 1 FROM public.clan_profiles AS c WHERE c.family_id = p.family_id AND lower(btrim(c.clan_name)) = lower(btrim(p.clan_name)))
   ORDER BY p.family_id, lower(btrim(p.clan_name)), p.created_at;
INSERT INTO public.person_clan_affiliations (family_id, person_id, clan_profile_id)
  SELECT p.family_id, p.id, (SELECT c.id FROM public.clan_profiles AS c
      WHERE c.family_id = p.family_id AND lower(btrim(c.clan_name)) = lower(btrim(p.clan_name)) ORDER BY c.created_at, c.id LIMIT 1)
    FROM public.persons AS p WHERE btrim(p.clan_name) <> '';
INSERT INTO public.person_cultural_affiliations (family_id, person_id, affiliation_label, language_code)
  SELECT p.family_id, p.id, g.label, g.language_code
    FROM public.persons AS p CROSS JOIN LATERAL public.bridge_cultural_group(p.ethnic_group) AS g WHERE g.label IS NOT NULL;

-- Partner links become unions. The old "spouse" never said which kind of marriage, so that stays empty.
INSERT INTO public.unions (id, family_id, union_type_code, status_code, certainty_code, notes, created_at)
  SELECT DISTINCT ON (family_id, least(person_id, related_person_id), greatest(person_id, related_person_id))
    id, family_id, CASE WHEN relationship_subtype = 'unmarried_partner' THEN 'unmarried_partner' END,
    CASE WHEN relationship_subtype = 'former_spouse' THEN 'former' ELSE 'current' END, certainty, notes, created_at
    FROM public.relationships WHERE relationship_type = 'spouse'
   ORDER BY family_id, least(person_id, related_person_id), greatest(person_id, related_person_id), created_at;
INSERT INTO public.union_partners (family_id, union_id, person_id)
  SELECT r.family_id, r.id, partner.id
    FROM public.relationships AS r JOIN public.unions AS u ON u.id = r.id
    CROSS JOIN LATERAL (VALUES (r.person_id), (r.related_person_id)) AS partner(id);
-- The same parent and child are linked once; an accidental second copy is dropped.
INSERT INTO public.parent_child_links (id, family_id, parent_person_id, child_person_id, parentage_type_code, certainty_code, source_notes, created_at)
  SELECT DISTINCT ON (parent_id, child_id) id, family_id, parent_id, child_id,
    CASE WHEN relationship_subtype IN ('biological', 'adoptive', 'step', 'foster', 'guardian') THEN relationship_subtype ELSE 'biological' END,
    certainty, notes, created_at
    FROM (SELECT r.*, CASE WHEN relationship_type = 'parent' THEN person_id ELSE related_person_id END AS parent_id,
                 CASE WHEN relationship_type = 'parent' THEN related_person_id ELSE person_id END AS child_id
            FROM public.relationships AS r WHERE relationship_type IN ('parent', 'child')) AS links
   ORDER BY parent_id, child_id, created_at;


UPDATE public.media AS m SET
  web_storage_path = m.storage_path, uploaded_by = m.contributor_id, updated_at = m.created_at,
  event_year = extract(year FROM m.recording_date), event_month = extract(month FROM m.recording_date), event_day = extract(day FROM m.recording_date);
UPDATE public.media AS m SET mime_type = COALESCE(o.metadata ->> 'mimetype', m.mime_type), file_size_bytes = (o.metadata ->> 'size')::bigint
  FROM storage.objects AS o WHERE o.bucket_id = 'heritage-media' AND o.name = m.storage_path;
ALTER TABLE public.media ALTER COLUMN web_storage_path SET NOT NULL, ALTER COLUMN uploaded_by SET NOT NULL;
INSERT INTO public.media_person_tags (family_id, media_id, person_id)
  SELECT family_id, id, person_id FROM public.media WHERE person_id IS NOT NULL;

UPDATE public.praise_poetry SET vernacular_text = content;

UPDATE public.oral_histories SET summary = description, created_by = contributor_id,
  era_year = extract(year FROM recording_date), era_month = extract(month FROM recording_date), era_day = extract(day FROM recording_date);
ALTER TABLE public.oral_histories ALTER COLUMN created_by SET NOT NULL;
INSERT INTO public.oral_history_persons (family_id, oral_history_id, person_id)
  SELECT family_id, id, person_id FROM public.oral_histories WHERE person_id IS NOT NULL;

UPDATE public.timeline_events SET
  event_year = extract(year FROM event_date), event_month = extract(month FROM event_date), event_day = extract(day FROM event_date);
INSERT INTO public.timeline_event_persons (family_id, timeline_event_id, person_id)
  SELECT family_id, id, person_id FROM public.timeline_events WHERE person_id IS NOT NULL;

ALTER TABLE public.family_invites VALIDATE CONSTRAINT family_invites_accepted_by_fkey;

-- These start after the copy, so it keeps every "last changed" time and is not logged as activity.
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
      WHEN target = 'oral_histories' THEN 'oral_histories'
      WHEN target IN ('albums', 'praise_poetry', 'timeline_events', 'family_stories', 'family_invites') THEN 'created_by'
      ELSE '' END;
    EXECUTE format('DROP TRIGGER IF EXISTS lock_record_family ON public.%I', target);
    EXECUTE format('CREATE TRIGGER lock_record_family BEFORE UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.lock_record_family_and_attribution(%L)', target, author);
  END LOOP;
  FOREACH target IN ARRAY ARRAY['profiles', 'families', 'clan_profiles', 'persons', 'unions', 'parent_child_links', 'albums',
    'media', 'praise_poetry', 'oral_histories', 'timeline_events', 'family_stories'] LOOP
    EXECUTE format('CREATE TRIGGER set_updated_at BEFORE UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.set_updated_at()', target);
  END LOOP;
END $$;
CREATE TRIGGER remove_empty_union AFTER DELETE ON public.union_partners FOR EACH ROW EXECUTE FUNCTION public.remove_empty_union();
CREATE TRIGGER record_audit_log AFTER INSERT OR UPDATE OR DELETE ON public.persons FOR EACH ROW EXECUTE FUNCTION public.record_audit_log();
CREATE TRIGGER record_audit_log AFTER INSERT OR UPDATE OR DELETE ON public.parent_child_links FOR EACH ROW EXECUTE FUNCTION public.record_audit_log();
CREATE TRIGGER record_audit_log AFTER INSERT OR UPDATE OR DELETE ON public.unions FOR EACH ROW EXECUTE FUNCTION public.record_audit_log();
CREATE TRIGGER record_audit_log AFTER INSERT OR UPDATE OR DELETE ON public.family_roles FOR EACH ROW EXECUTE FUNCTION public.record_audit_log();

-- 8. Access rules ------------------------------------------------------------------

DO $$
DECLARE
  target text;
  policy_name text;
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

  -- The previous policies on these tables are replaced by the ones below.
  FOR target, policy_name IN SELECT p.tablename, p.policyname FROM pg_policies AS p
     WHERE p.schemaname = 'public' AND p.policyname <> 'Signed-in people read this list' AND p.tablename <> 'relationships' LOOP
    EXECUTE format('DROP POLICY %I ON public.%I', policy_name, target);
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

-- Sets the clan and cultural group a person's form shows: their first ones. Any others are left alone.
CREATE FUNCTION public.set_person_affiliations(
  p_family_id uuid,
  p_person_id uuid,
  p_clan_name text,
  p_clan_affiliation_type text,
  p_cultural_label text,
  p_cultural_language text
)
RETURNS void
LANGUAGE plpgsql SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  clan_label text := btrim(COALESCE(p_clan_name, ''));
  cultural text := btrim(COALESCE(p_cultural_label, ''));
  clan_id uuid;
  shown_id uuid;
BEGIN
  SELECT id INTO shown_id FROM public.person_clan_affiliations WHERE person_id = p_person_id ORDER BY created_at, id LIMIT 1;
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
      VALUES (p_family_id, p_person_id, clan_id, p_clan_affiliation_type);
    ELSIF EXISTS (SELECT 1 FROM public.person_clan_affiliations WHERE person_id = p_person_id AND id <> shown_id
        AND clan_profile_id = clan_id AND affiliation_type_code IS NOT DISTINCT FROM p_clan_affiliation_type) THEN
      DELETE FROM public.person_clan_affiliations WHERE id = shown_id;
    ELSE
      UPDATE public.person_clan_affiliations SET clan_profile_id = clan_id, affiliation_type_code = p_clan_affiliation_type WHERE id = shown_id;
    END IF;
  END IF;

  SELECT id INTO shown_id FROM public.person_cultural_affiliations WHERE person_id = p_person_id ORDER BY created_at, id LIMIT 1;
  IF cultural = '' THEN
    DELETE FROM public.person_cultural_affiliations WHERE id = shown_id;
  ELSIF shown_id IS NULL THEN
    INSERT INTO public.person_cultural_affiliations (family_id, person_id, affiliation_label, language_code)
    VALUES (p_family_id, p_person_id, cultural, p_cultural_language);
  ELSIF EXISTS (SELECT 1 FROM public.person_cultural_affiliations WHERE person_id = p_person_id AND id <> shown_id AND affiliation_label = cultural) THEN
    DELETE FROM public.person_cultural_affiliations WHERE id = shown_id;
  ELSE
    UPDATE public.person_cultural_affiliations SET affiliation_label = cultural, language_code = p_cultural_language WHERE id = shown_id;
  END IF;
END;
$$;

-- Adds a person, or changes only the fields given in p_person.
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

  PERFORM public.set_person_affiliations(p_family_id, saved_id, p_clan_name, p_clan_affiliation_type, p_cultural_label, p_cultural_language);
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
  VALUES (p_family_id, p_album_id, p_media_type, p_mime_type, p_file_size_bytes, p_storage_path, btrim(COALESCE(p_caption, '')),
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
  public.set_person_affiliations(uuid, uuid, text, text, text, text),
  public.save_person(uuid, jsonb, uuid, text, text, text, text),
  public.create_union(uuid, uuid, uuid, text, text, text, text),
  public.save_memory(uuid, text, text, text, text, bigint, text, uuid, uuid, date),
  public.save_timeline_event(uuid, text, text, date, text, text, uuid),
  public.is_person_minor(uuid)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION
  public.ensure_own_profile(),
  public.create_family_space(text, text, text, text, text, date, text),
  public.set_person_affiliations(uuid, uuid, text, text, text, text),
  public.save_person(uuid, jsonb, uuid, text, text, text, text),
  public.create_union(uuid, uuid, uuid, text, text, text, text),
  public.save_memory(uuid, text, text, text, text, bigint, text, uuid, uuid, date),
  public.save_timeline_event(uuid, text, text, date, text, text, uuid),
  public.is_person_minor(uuid)
  TO authenticated, service_role;

-- 10. Bridge from the published app ------------------------------------------------
-- Until the updated app is published, the live one still saves into the old columns. These
-- triggers copy such saves into the new shape. Remove them together with the old columns.

CREATE FUNCTION public.bridge_previous_columns()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  is_new boolean := TG_OP = 'INSERT';
BEGIN
  IF TG_TABLE_NAME = 'families' THEN
    IF NEW.cover_image_url IS NOT NULL AND (is_new OR NEW.cover_image_url IS DISTINCT FROM OLD.cover_image_url) THEN
      NEW.cover_storage_path := NEW.cover_image_url;
    END IF;
  ELSIF TG_TABLE_NAME = 'clan_profiles' THEN
    IF NEW.clan_description <> '' AND (is_new OR NEW.clan_description <> OLD.clan_description) THEN
      NEW.origin_story := NEW.clan_description;
    END IF;
    IF NEW.ethnic_group <> 'other' AND (is_new OR NEW.ethnic_group <> OLD.ethnic_group) THEN
      NEW.language_code := (public.bridge_cultural_group(NEW.ethnic_group)).language_code;
    END IF;
  ELSIF TG_TABLE_NAME = 'persons' THEN
    IF (is_new AND NEW.birth_date IS NOT NULL) OR (NOT is_new AND NEW.birth_date IS DISTINCT FROM OLD.birth_date) THEN
      NEW.birth_year := extract(year FROM NEW.birth_date);
      NEW.birth_month := extract(month FROM NEW.birth_date);
      NEW.birth_day := extract(day FROM NEW.birth_date);
      NEW.birth_precision_code := 'unknown';
    END IF;
    IF (is_new AND NEW.death_date IS NOT NULL) OR (NOT is_new AND NEW.death_date IS DISTINCT FROM OLD.death_date) THEN
      NEW.is_living := NEW.death_date IS NULL;
      NEW.death_year := extract(year FROM NEW.death_date);
      NEW.death_month := extract(month FROM NEW.death_date);
      NEW.death_day := extract(day FROM NEW.death_date);
      NEW.death_precision_code := 'unknown';
    END IF;
    IF (is_new AND concat(NEW.home_village, NEW.town_city, NEW.province) <> '')
       OR (NOT is_new AND (NEW.home_village, NEW.town_city, NEW.province) IS DISTINCT FROM (OLD.home_village, OLD.town_city, OLD.province)) THEN
      NEW.birth_place := concat_ws(', ', NULLIF(btrim(NEW.home_village), ''), NULLIF(btrim(NEW.town_city), ''), NULLIF(btrim(NEW.province), ''));
    END IF;
    IF NEW.profile_photo_url IS NOT NULL AND (is_new OR NEW.profile_photo_url IS DISTINCT FROM OLD.profile_photo_url) THEN
      NEW.avatar_storage_path := NEW.profile_photo_url;
    END IF;
  ELSIF TG_TABLE_NAME = 'media' THEN
    NEW.web_storage_path := COALESCE(NEW.web_storage_path, NEW.storage_path);
    NEW.storage_path := COALESCE(NEW.storage_path, NEW.web_storage_path);
    NEW.uploaded_by := COALESCE(NEW.uploaded_by, NEW.contributor_id);
    NEW.contributor_id := NEW.uploaded_by;
    IF NEW.recording_date IS NOT NULL AND NEW.event_year IS NULL THEN
      NEW.event_year := extract(year FROM NEW.recording_date);
      NEW.event_month := extract(month FROM NEW.recording_date);
      NEW.event_day := extract(day FROM NEW.recording_date);
    END IF;
  ELSIF TG_TABLE_NAME = 'oral_histories' THEN
    NEW.created_by := COALESCE(NEW.created_by, NEW.contributor_id);
    NEW.contributor_id := NEW.created_by;
    NEW.summary := COALESCE(NULLIF(NEW.summary, ''), NEW.description);
    IF NEW.recording_date IS NOT NULL AND NEW.era_year IS NULL THEN
      NEW.era_year := extract(year FROM NEW.recording_date);
      NEW.era_month := extract(month FROM NEW.recording_date);
      NEW.era_day := extract(day FROM NEW.recording_date);
    END IF;
  ELSIF TG_TABLE_NAME = 'praise_poetry' THEN
    NEW.vernacular_text := COALESCE(NULLIF(NEW.vernacular_text, ''), NEW.content);
  ELSIF TG_TABLE_NAME = 'timeline_events' THEN
    IF NEW.event_date IS NOT NULL AND NEW.event_year IS NULL THEN
      NEW.event_year := extract(year FROM NEW.event_date);
      NEW.event_month := extract(month FROM NEW.event_date);
      NEW.event_day := extract(day FROM NEW.event_date);
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE FUNCTION public.bridge_previous_links()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF TG_TABLE_NAME = 'media' THEN
    INSERT INTO public.media_person_tags (family_id, media_id, person_id) VALUES (NEW.family_id, NEW.id, NEW.person_id);
  ELSIF TG_TABLE_NAME = 'oral_histories' THEN
    INSERT INTO public.oral_history_persons (family_id, oral_history_id, person_id) VALUES (NEW.family_id, NEW.id, NEW.person_id);
  ELSIF TG_TABLE_NAME = 'timeline_events' THEN
    INSERT INTO public.timeline_event_persons (family_id, timeline_event_id, person_id) VALUES (NEW.family_id, NEW.id, NEW.person_id);
  ELSE
    PERFORM public.set_person_affiliations(NEW.family_id, NEW.id, NEW.clan_name, NULL, g.label, g.language_code)
      FROM public.bridge_cultural_group(NEW.ethnic_group) AS g;
  END IF;
  RETURN NULL;
END;
$$;

CREATE FUNCTION public.bridge_previous_relationships()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF TG_OP <> 'INSERT' THEN
    DELETE FROM public.parent_child_links WHERE id = OLD.id;
    DELETE FROM public.unions WHERE id = OLD.id;
  END IF;
  IF TG_OP <> 'DELETE' THEN
    IF NEW.relationship_type IN ('parent', 'child') THEN
      INSERT INTO public.parent_child_links (id, family_id, parent_person_id, child_person_id, parentage_type_code, certainty_code, source_notes)
      VALUES (NEW.id, NEW.family_id,
        CASE WHEN NEW.relationship_type = 'parent' THEN NEW.person_id ELSE NEW.related_person_id END,
        CASE WHEN NEW.relationship_type = 'parent' THEN NEW.related_person_id ELSE NEW.person_id END,
        CASE WHEN NEW.relationship_subtype IN ('biological', 'adoptive', 'step', 'foster', 'guardian') THEN NEW.relationship_subtype ELSE 'biological' END,
        NEW.certainty, NEW.notes)
      ON CONFLICT (parent_person_id, child_person_id) DO NOTHING;
    ELSIF NEW.relationship_type = 'spouse' THEN
      INSERT INTO public.unions (id, family_id, union_type_code, status_code, certainty_code, notes)
      VALUES (NEW.id, NEW.family_id, CASE WHEN NEW.relationship_subtype = 'unmarried_partner' THEN 'unmarried_partner' END,
        CASE WHEN NEW.relationship_subtype = 'former_spouse' THEN 'former' ELSE 'current' END, NEW.certainty, NEW.notes);
      INSERT INTO public.union_partners (family_id, union_id, person_id)
      VALUES (NEW.family_id, NEW.id, NEW.person_id), (NEW.family_id, NEW.id, NEW.related_person_id);
    END IF;
  END IF;
  RETURN NULL;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.bridge_previous_columns(), public.bridge_previous_links(), public.bridge_previous_relationships(),
  public.bridge_cultural_group(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.bridge_cultural_group(text) TO authenticated, service_role;

CREATE TRIGGER bridge_previous_columns BEFORE INSERT OR UPDATE ON public.families FOR EACH ROW EXECUTE FUNCTION public.bridge_previous_columns();
CREATE TRIGGER bridge_previous_columns BEFORE INSERT OR UPDATE ON public.clan_profiles FOR EACH ROW EXECUTE FUNCTION public.bridge_previous_columns();
CREATE TRIGGER bridge_previous_columns BEFORE INSERT OR UPDATE ON public.persons FOR EACH ROW EXECUTE FUNCTION public.bridge_previous_columns();
CREATE TRIGGER bridge_previous_columns BEFORE INSERT ON public.media FOR EACH ROW EXECUTE FUNCTION public.bridge_previous_columns();
CREATE TRIGGER bridge_previous_columns BEFORE INSERT ON public.oral_histories FOR EACH ROW EXECUTE FUNCTION public.bridge_previous_columns();
CREATE TRIGGER bridge_previous_columns BEFORE INSERT ON public.praise_poetry FOR EACH ROW EXECUTE FUNCTION public.bridge_previous_columns();
CREATE TRIGGER bridge_previous_columns BEFORE INSERT ON public.timeline_events FOR EACH ROW EXECUTE FUNCTION public.bridge_previous_columns();
CREATE TRIGGER bridge_previous_links AFTER INSERT ON public.media FOR EACH ROW WHEN (NEW.person_id IS NOT NULL) EXECUTE FUNCTION public.bridge_previous_links();
CREATE TRIGGER bridge_previous_links AFTER INSERT ON public.oral_histories FOR EACH ROW WHEN (NEW.person_id IS NOT NULL) EXECUTE FUNCTION public.bridge_previous_links();
CREATE TRIGGER bridge_previous_links AFTER INSERT ON public.timeline_events FOR EACH ROW WHEN (NEW.person_id IS NOT NULL) EXECUTE FUNCTION public.bridge_previous_links();
CREATE TRIGGER bridge_previous_links_added AFTER INSERT ON public.persons FOR EACH ROW
  WHEN (NEW.clan_name <> '' OR NEW.ethnic_group <> 'other') EXECUTE FUNCTION public.bridge_previous_links();
CREATE TRIGGER bridge_previous_links_changed AFTER UPDATE ON public.persons FOR EACH ROW
  WHEN (NEW.clan_name <> OLD.clan_name OR NEW.ethnic_group <> OLD.ethnic_group) EXECUTE FUNCTION public.bridge_previous_links();
CREATE TRIGGER bridge_previous_relationships AFTER INSERT OR UPDATE OR DELETE ON public.relationships
  FOR EACH ROW EXECUTE FUNCTION public.bridge_previous_relationships();

COMMENT ON TABLE public.relationships IS 'DEPRECATED: replaced by parent_child_links, unions and union_partners';
COMMENT ON COLUMN public.profiles.avatar_url IS 'DEPRECATED: replaced by avatar_storage_path';
COMMENT ON COLUMN public.families.cover_image_url IS 'DEPRECATED: replaced by cover_storage_path';
COMMENT ON COLUMN public.clan_profiles.clan_description IS 'DEPRECATED: replaced by origin_story';
COMMENT ON COLUMN public.clan_profiles.ethnic_group IS 'DEPRECATED: replaced by language_code';
COMMENT ON COLUMN public.persons.birth_date IS 'DEPRECATED: replaced by birth_year, birth_month and birth_day';
COMMENT ON COLUMN public.persons.death_date IS 'DEPRECATED: replaced by death_year, death_month and death_day';
COMMENT ON COLUMN public.persons.home_village IS 'DEPRECATED: replaced by birth_place';
COMMENT ON COLUMN public.persons.town_city IS 'DEPRECATED: replaced by birth_place';
COMMENT ON COLUMN public.persons.province IS 'DEPRECATED: replaced by birth_place';
COMMENT ON COLUMN public.persons.profile_photo_url IS 'DEPRECATED: replaced by avatar_storage_path';
COMMENT ON COLUMN public.persons.clan_name IS 'DEPRECATED: replaced by person_clan_affiliations';
COMMENT ON COLUMN public.persons.clan_description IS 'DEPRECATED: replaced by biography';
COMMENT ON COLUMN public.persons.ethnic_group IS 'DEPRECATED: replaced by person_cultural_affiliations';
COMMENT ON COLUMN public.media.storage_path IS 'DEPRECATED: replaced by web_storage_path';
COMMENT ON COLUMN public.media.contributor_id IS 'DEPRECATED: replaced by uploaded_by';
COMMENT ON COLUMN public.media.person_id IS 'DEPRECATED: replaced by media_person_tags';
COMMENT ON COLUMN public.media.title IS 'DEPRECATED: replaced by caption';
COMMENT ON COLUMN public.media.description IS 'DEPRECATED: replaced by caption';
COMMENT ON COLUMN public.media.recording_date IS 'DEPRECATED: replaced by event_year, event_month and event_day';
COMMENT ON COLUMN public.praise_poetry.content IS 'DEPRECATED: replaced by vernacular_text';
COMMENT ON COLUMN public.praise_poetry.person_id IS 'DEPRECATED: no longer used by the app';
COMMENT ON COLUMN public.oral_histories.description IS 'DEPRECATED: replaced by summary';
COMMENT ON COLUMN public.oral_histories.contributor_id IS 'DEPRECATED: replaced by created_by';
COMMENT ON COLUMN public.oral_histories.person_id IS 'DEPRECATED: replaced by oral_history_persons';
COMMENT ON COLUMN public.oral_histories.recording_date IS 'DEPRECATED: replaced by era_year, era_month and era_day';
COMMENT ON COLUMN public.timeline_events.event_date IS 'DEPRECATED: replaced by event_year, event_month and event_day';
COMMENT ON COLUMN public.timeline_events.person_id IS 'DEPRECATED: replaced by timeline_event_persons';
COMMENT ON FUNCTION public.create_family_space(text, text, text, text, date, text) IS 'DEPRECATED: used only by the previously published app';
COMMENT ON FUNCTION public.save_audio_memory(uuid, text, text, text, uuid, uuid, date) IS 'DEPRECATED: used only by the previously published app';
ALTER FUNCTION public.create_family_space(text, text, text, text, date, text) SET search_path = public;
