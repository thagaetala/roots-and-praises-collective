CREATE TABLE public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name text NOT NULL DEFAULT '',
  avatar_url text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users manage their own profile" ON public.profiles FOR ALL TO authenticated USING (id = (select auth.uid())) WITH CHECK (id = (select auth.uid()));
CREATE FUNCTION public.create_profile_for_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, display_name)
  VALUES (
    NEW.id,
    COALESCE(NULLIF(NEW.raw_user_meta_data ->> 'full_name', ''), NULLIF(NEW.raw_user_meta_data ->> 'name', ''), split_part(COALESCE(NEW.email, ''), '@', 1), '')
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.create_profile_for_new_user() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER on_auth_user_created_create_profile
AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.create_profile_for_new_user();

CREATE TABLE public.families (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_by uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  surname text NOT NULL DEFAULT '',
  motto text NOT NULL DEFAULT '',
  description text NOT NULL DEFAULT '',
  cover_image_url text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX families_created_by_idx ON public.families (created_by);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.families TO authenticated;
GRANT ALL ON public.families TO service_role;
ALTER TABLE public.families ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.family_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id uuid NOT NULL REFERENCES public.families(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  role text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (family_id, user_id),
  CONSTRAINT family_roles_role_valid CHECK (role IN ('owner', 'editor', 'viewer'))
);
CREATE INDEX family_roles_user_family_idx ON public.family_roles (user_id, family_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.family_roles TO authenticated;
GRANT ALL ON public.family_roles TO service_role;
ALTER TABLE public.family_roles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Family members read collaborators" ON public.family_roles FOR SELECT TO authenticated
USING (user_id = (select auth.uid()) OR EXISTS (
  SELECT 1 FROM public.family_roles AS own_role
  WHERE own_role.family_id = family_roles.family_id AND own_role.user_id = (select auth.uid())
));
CREATE POLICY "Owners add collaborators" ON public.family_roles FOR INSERT TO authenticated
WITH CHECK (role IN ('editor', 'viewer') AND EXISTS (
  SELECT 1 FROM public.family_roles AS own_role
  WHERE own_role.family_id = family_roles.family_id AND own_role.user_id = (select auth.uid()) AND own_role.role = 'owner'
));
CREATE POLICY "Owners change collaborator roles" ON public.family_roles FOR UPDATE TO authenticated
USING (EXISTS (SELECT 1 FROM public.family_roles AS own_role WHERE own_role.family_id = family_roles.family_id AND own_role.user_id = (select auth.uid()) AND own_role.role = 'owner'))
WITH CHECK (EXISTS (SELECT 1 FROM public.family_roles AS own_role WHERE own_role.family_id = family_roles.family_id AND own_role.user_id = (select auth.uid()) AND own_role.role = 'owner'));
CREATE POLICY "Owners remove collaborators" ON public.family_roles FOR DELETE TO authenticated
USING (EXISTS (SELECT 1 FROM public.family_roles AS own_role WHERE own_role.family_id = family_roles.family_id AND own_role.user_id = (select auth.uid()) AND own_role.role = 'owner'));

CREATE FUNCTION public.has_family_access(target_family_id uuid, minimum_role text DEFAULT 'viewer')
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.family_roles AS fr
    WHERE fr.family_id = target_family_id
      AND fr.user_id = (select auth.uid())
      AND CASE minimum_role
        WHEN 'viewer' THEN fr.role IN ('owner', 'editor', 'viewer')
        WHEN 'editor' THEN fr.role IN ('owner', 'editor')
        WHEN 'owner' THEN fr.role = 'owner'
        ELSE false
      END
  )
$$;
REVOKE EXECUTE ON FUNCTION public.has_family_access(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.has_family_access(uuid, text) TO authenticated, service_role;

CREATE POLICY "Collaborators read families" ON public.families FOR SELECT TO authenticated
USING (public.has_family_access(id, 'viewer'));
CREATE POLICY "Signed-in users create families" ON public.families FOR INSERT TO authenticated
WITH CHECK (created_by = (select auth.uid()));
CREATE POLICY "Owners and editors update families" ON public.families FOR UPDATE TO authenticated
USING (public.has_family_access(id, 'editor')) WITH CHECK (public.has_family_access(id, 'editor'));
CREATE POLICY "Owners delete families" ON public.families FOR DELETE TO authenticated
USING (public.has_family_access(id, 'owner'));
CREATE POLICY "Creators add themselves as owner" ON public.family_roles FOR INSERT TO authenticated
WITH CHECK (user_id = (select auth.uid()) AND role = 'owner' AND EXISTS (
  SELECT 1 FROM public.families AS f WHERE f.id = family_roles.family_id AND f.created_by = (select auth.uid())
));

CREATE TABLE public.persons (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id uuid NOT NULL REFERENCES public.families(id) ON DELETE CASCADE,
  full_name text NOT NULL,
  surname text NOT NULL DEFAULT '',
  gender text NOT NULL DEFAULT 'other',
  birth_date date,
  death_date date,
  home_village text NOT NULL DEFAULT '',
  town_city text NOT NULL DEFAULT '',
  province text NOT NULL DEFAULT '',
  biography text NOT NULL DEFAULT '',
  profile_photo_url text,
  clan_name text NOT NULL DEFAULT '',
  clan_description text NOT NULL DEFAULT '',
  praise_name text NOT NULL DEFAULT '',
  ethnic_group text NOT NULL DEFAULT 'other',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT persons_gender_valid CHECK (gender IN ('male', 'female', 'other', 'unspecified')),
  CONSTRAINT persons_ethnic_group_valid CHECK (ethnic_group IN ('pedi', 'tswana', 'zulu', 'xhosa', 'venda', 'tsonga', 'sotho', 'ndebele', 'swati', 'other'))
);
CREATE INDEX persons_family_id_idx ON public.persons (family_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.persons TO authenticated;
GRANT ALL ON public.persons TO service_role;
ALTER TABLE public.persons ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Collaborators read persons" ON public.persons FOR SELECT TO authenticated USING (public.has_family_access(family_id, 'viewer'));
CREATE POLICY "Editors create persons" ON public.persons FOR INSERT TO authenticated WITH CHECK (public.has_family_access(family_id, 'editor'));
CREATE POLICY "Editors update persons" ON public.persons FOR UPDATE TO authenticated USING (public.has_family_access(family_id, 'editor')) WITH CHECK (public.has_family_access(family_id, 'editor'));
CREATE POLICY "Owners delete persons" ON public.persons FOR DELETE TO authenticated USING (public.has_family_access(family_id, 'owner'));

CREATE TABLE public.relationships (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id uuid NOT NULL REFERENCES public.families(id) ON DELETE CASCADE,
  person_id uuid NOT NULL REFERENCES public.persons(id) ON DELETE CASCADE,
  related_person_id uuid NOT NULL REFERENCES public.persons(id) ON DELETE CASCADE,
  relationship_type text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT relationships_type_valid CHECK (relationship_type IN ('parent', 'child', 'spouse', 'sibling', 'other'))
);
CREATE INDEX relationships_family_id_idx ON public.relationships (family_id);
CREATE INDEX relationships_person_id_idx ON public.relationships (person_id);
CREATE INDEX relationships_related_person_id_idx ON public.relationships (related_person_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.relationships TO authenticated;
GRANT ALL ON public.relationships TO service_role;
ALTER TABLE public.relationships ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Collaborators read relationships" ON public.relationships FOR SELECT TO authenticated USING (public.has_family_access(family_id, 'viewer'));
CREATE POLICY "Editors create relationships" ON public.relationships FOR INSERT TO authenticated WITH CHECK (public.has_family_access(family_id, 'editor'));
CREATE POLICY "Editors update relationships" ON public.relationships FOR UPDATE TO authenticated USING (public.has_family_access(family_id, 'editor')) WITH CHECK (public.has_family_access(family_id, 'editor'));
CREATE POLICY "Owners delete relationships" ON public.relationships FOR DELETE TO authenticated USING (public.has_family_access(family_id, 'owner'));

CREATE TABLE public.clan_profiles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id uuid NOT NULL REFERENCES public.families(id) ON DELETE CASCADE,
  clan_name text NOT NULL DEFAULT '',
  clan_description text NOT NULL DEFAULT '',
  ethnic_group text NOT NULL DEFAULT 'other',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT clan_profiles_ethnic_group_valid CHECK (ethnic_group IN ('pedi', 'tswana', 'zulu', 'xhosa', 'venda', 'tsonga', 'sotho', 'ndebele', 'swati', 'other'))
);
CREATE INDEX clan_profiles_family_id_idx ON public.clan_profiles (family_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.clan_profiles TO authenticated;
GRANT ALL ON public.clan_profiles TO service_role;
ALTER TABLE public.clan_profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Collaborators read clan profiles" ON public.clan_profiles FOR SELECT TO authenticated USING (public.has_family_access(family_id, 'viewer'));
CREATE POLICY "Editors create clan profiles" ON public.clan_profiles FOR INSERT TO authenticated WITH CHECK (public.has_family_access(family_id, 'editor'));
CREATE POLICY "Editors update clan profiles" ON public.clan_profiles FOR UPDATE TO authenticated USING (public.has_family_access(family_id, 'editor')) WITH CHECK (public.has_family_access(family_id, 'editor'));
CREATE POLICY "Owners delete clan profiles" ON public.clan_profiles FOR DELETE TO authenticated USING (public.has_family_access(family_id, 'owner'));

CREATE TABLE public.praise_poetry (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id uuid NOT NULL REFERENCES public.families(id) ON DELETE CASCADE,
  title text NOT NULL,
  poetry_type text NOT NULL DEFAULT 'clan_praises',
  content text NOT NULL DEFAULT '',
  person_id uuid REFERENCES public.persons(id) ON DELETE SET NULL,
  created_by uuid NOT NULL REFERENCES public.profiles(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT praise_poetry_type_valid CHECK (poetry_type IN ('dithoko', 'izithakazelo', 'clan_praises', 'family_motto'))
);
CREATE INDEX praise_poetry_family_id_idx ON public.praise_poetry (family_id);
CREATE INDEX praise_poetry_person_id_idx ON public.praise_poetry (person_id);
CREATE INDEX praise_poetry_created_by_idx ON public.praise_poetry (created_by);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.praise_poetry TO authenticated;
GRANT ALL ON public.praise_poetry TO service_role;
ALTER TABLE public.praise_poetry ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Collaborators read praise poetry" ON public.praise_poetry FOR SELECT TO authenticated USING (public.has_family_access(family_id, 'viewer'));
CREATE POLICY "Editors create praise poetry" ON public.praise_poetry FOR INSERT TO authenticated WITH CHECK (created_by = (select auth.uid()) AND public.has_family_access(family_id, 'editor'));
CREATE POLICY "Editors update praise poetry" ON public.praise_poetry FOR UPDATE TO authenticated USING (public.has_family_access(family_id, 'editor')) WITH CHECK (public.has_family_access(family_id, 'editor'));
CREATE POLICY "Owners delete praise poetry" ON public.praise_poetry FOR DELETE TO authenticated USING (public.has_family_access(family_id, 'owner'));

CREATE TABLE public.albums (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id uuid NOT NULL REFERENCES public.families(id) ON DELETE CASCADE,
  title text NOT NULL,
  description text NOT NULL DEFAULT '',
  created_by uuid NOT NULL REFERENCES public.profiles(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX albums_family_id_idx ON public.albums (family_id);
CREATE INDEX albums_created_by_idx ON public.albums (created_by);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.albums TO authenticated;
GRANT ALL ON public.albums TO service_role;
ALTER TABLE public.albums ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Collaborators read albums" ON public.albums FOR SELECT TO authenticated USING (public.has_family_access(family_id, 'viewer'));
CREATE POLICY "Editors create albums" ON public.albums FOR INSERT TO authenticated WITH CHECK (created_by = (select auth.uid()) AND public.has_family_access(family_id, 'editor'));
CREATE POLICY "Editors update albums" ON public.albums FOR UPDATE TO authenticated USING (public.has_family_access(family_id, 'editor')) WITH CHECK (public.has_family_access(family_id, 'editor'));
CREATE POLICY "Owners delete albums" ON public.albums FOR DELETE TO authenticated USING (public.has_family_access(family_id, 'owner'));

CREATE TABLE public.media (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id uuid NOT NULL REFERENCES public.families(id) ON DELETE CASCADE,
  album_id uuid REFERENCES public.albums(id) ON DELETE SET NULL,
  person_id uuid REFERENCES public.persons(id) ON DELETE SET NULL,
  title text NOT NULL DEFAULT '',
  description text NOT NULL DEFAULT '',
  media_type text NOT NULL,
  storage_path text NOT NULL,
  caption text NOT NULL DEFAULT '',
  recording_date date,
  contributor_id uuid NOT NULL REFERENCES public.profiles(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT media_type_valid CHECK (media_type IN ('photo', 'audio', 'document'))
);
CREATE INDEX media_family_id_idx ON public.media (family_id);
CREATE INDEX media_album_id_idx ON public.media (album_id);
CREATE INDEX media_person_id_idx ON public.media (person_id);
CREATE INDEX media_contributor_id_idx ON public.media (contributor_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.media TO authenticated;
GRANT ALL ON public.media TO service_role;
ALTER TABLE public.media ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Collaborators read media" ON public.media FOR SELECT TO authenticated USING (public.has_family_access(family_id, 'viewer'));
CREATE POLICY "Editors add media" ON public.media FOR INSERT TO authenticated WITH CHECK (contributor_id = (select auth.uid()) AND public.has_family_access(family_id, 'editor'));
CREATE POLICY "Editors update media" ON public.media FOR UPDATE TO authenticated USING (public.has_family_access(family_id, 'editor')) WITH CHECK (public.has_family_access(family_id, 'editor'));
CREATE POLICY "Owners delete media" ON public.media FOR DELETE TO authenticated USING (public.has_family_access(family_id, 'owner'));

CREATE TABLE public.oral_histories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id uuid NOT NULL REFERENCES public.families(id) ON DELETE CASCADE,
  media_id uuid REFERENCES public.media(id) ON DELETE SET NULL,
  person_id uuid REFERENCES public.persons(id) ON DELETE SET NULL,
  title text NOT NULL,
  description text NOT NULL DEFAULT '',
  contributor_id uuid NOT NULL REFERENCES public.profiles(id),
  recording_date date,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX oral_histories_family_id_idx ON public.oral_histories (family_id);
CREATE INDEX oral_histories_media_id_idx ON public.oral_histories (media_id);
CREATE INDEX oral_histories_person_id_idx ON public.oral_histories (person_id);
CREATE INDEX oral_histories_contributor_id_idx ON public.oral_histories (contributor_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.oral_histories TO authenticated;
GRANT ALL ON public.oral_histories TO service_role;
ALTER TABLE public.oral_histories ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Collaborators read oral histories" ON public.oral_histories FOR SELECT TO authenticated USING (public.has_family_access(family_id, 'viewer'));
CREATE POLICY "Editors add oral histories" ON public.oral_histories FOR INSERT TO authenticated WITH CHECK (contributor_id = (select auth.uid()) AND public.has_family_access(family_id, 'editor'));
CREATE POLICY "Editors update oral histories" ON public.oral_histories FOR UPDATE TO authenticated USING (public.has_family_access(family_id, 'editor')) WITH CHECK (public.has_family_access(family_id, 'editor'));
CREATE POLICY "Owners delete oral histories" ON public.oral_histories FOR DELETE TO authenticated USING (public.has_family_access(family_id, 'owner'));

CREATE TABLE public.timeline_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id uuid NOT NULL REFERENCES public.families(id) ON DELETE CASCADE,
  person_id uuid REFERENCES public.persons(id) ON DELETE SET NULL,
  title text NOT NULL,
  description text NOT NULL DEFAULT '',
  event_type text NOT NULL DEFAULT 'milestone',
  event_date date,
  location text NOT NULL DEFAULT '',
  created_by uuid NOT NULL REFERENCES public.profiles(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT timeline_event_type_valid CHECK (event_type IN ('birth', 'death', 'marriage', 'relocation', 'milestone'))
);
CREATE INDEX timeline_events_family_date_idx ON public.timeline_events (family_id, event_date);
CREATE INDEX timeline_events_person_id_idx ON public.timeline_events (person_id);
CREATE INDEX timeline_events_created_by_idx ON public.timeline_events (created_by);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.timeline_events TO authenticated;
GRANT ALL ON public.timeline_events TO service_role;
ALTER TABLE public.timeline_events ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Collaborators read timeline events" ON public.timeline_events FOR SELECT TO authenticated USING (public.has_family_access(family_id, 'viewer'));
CREATE POLICY "Editors add timeline events" ON public.timeline_events FOR INSERT TO authenticated WITH CHECK (created_by = (select auth.uid()) AND public.has_family_access(family_id, 'editor'));
CREATE POLICY "Editors update timeline events" ON public.timeline_events FOR UPDATE TO authenticated USING (public.has_family_access(family_id, 'editor')) WITH CHECK (public.has_family_access(family_id, 'editor'));
CREATE POLICY "Owners delete timeline events" ON public.timeline_events FOR DELETE TO authenticated USING (public.has_family_access(family_id, 'owner'));