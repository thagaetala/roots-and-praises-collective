-- 1. An invitation is only as good as its sender's current ownership.
CREATE OR REPLACE FUNCTION public.accept_family_invite(invite_token uuid)
RETURNS TABLE(family_id uuid, role text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
#variable_conflict use_column
DECLARE
  current_family_id uuid;
  invited_role text;
  required_email text;
  sender_id uuid;
  current_user_id uuid := auth.uid();
  current_email text := lower(COALESCE(auth.jwt() ->> 'email', ''));
BEGIN
  IF current_user_id IS NULL THEN
    RAISE EXCEPTION 'A signed-in account is required to accept an invitation';
  END IF;

  SELECT fi.family_id, fi.role, lower(COALESCE(fi.invited_email, '')), fi.created_by
    INTO current_family_id, invited_role, required_email, sender_id
    FROM public.family_invites AS fi
   WHERE fi.token = invite_token
     AND fi.accepted_at IS NULL
     AND fi.expires_at > now()
   FOR UPDATE;

  IF current_family_id IS NULL THEN
    RAISE EXCEPTION 'This invitation is invalid, expired, or already used';
  END IF;
  -- Locked, so an ownership change at the same moment is either seen here or waits for this to finish.
  PERFORM 1
     FROM public.family_roles AS sender
     JOIN public.profiles AS account ON account.id = sender.user_id
    WHERE sender.family_id = current_family_id
      AND sender.user_id = sender_id
      AND sender.role = 'owner'
      AND account.auth_user_id IS NOT NULL
      FOR SHARE OF sender;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'This invitation is no longer valid because its sender is not an Owner of this family';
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

-- 2. Only accept_family_invite, which runs with its own rights, may record an acceptance.
CREATE FUNCTION public.guard_invite_acceptance()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF current_user IN ('anon', 'authenticated') AND (
    (TG_OP = 'INSERT' AND (NEW.accepted_at IS NOT NULL OR NEW.accepted_by IS NOT NULL))
    OR (TG_OP = 'UPDATE' AND (NEW.accepted_at, NEW.accepted_by) IS DISTINCT FROM (OLD.accepted_at, OLD.accepted_by))
  ) THEN
    RAISE EXCEPTION 'Only the invited relative can accept an invitation' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.guard_invite_acceptance() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER guard_invite_acceptance BEFORE INSERT OR UPDATE ON public.family_invites
  FOR EACH ROW EXECUTE FUNCTION public.guard_invite_acceptance();

-- 3. The time a record was added is never chosen by the person saving it.
CREATE FUNCTION public.keep_saved_time()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF current_user IN ('anon', 'authenticated') THEN
    IF TG_OP = 'UPDATE' THEN
      NEW.created_at := OLD.created_at;
    -- Entries saved together are microseconds apart so they keep the order they were given in.
    ELSIF NEW.created_at IS NULL OR NEW.created_at < now() OR NEW.created_at > now() + interval '1 second' THEN
      NEW.created_at := now();
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.keep_saved_time() FROM PUBLIC, anon, authenticated;
DO $$
DECLARE
  target text;
BEGIN
  FOREACH target IN ARRAY ARRAY[
    'families', 'family_roles', 'family_invites', 'family_stories', 'persons', 'relationships',
    'parent_child_links', 'unions', 'clan_profiles', 'clan_surname_variants', 'person_clan_affiliations',
    'person_cultural_affiliations', 'praise_poetry', 'albums', 'media', 'oral_histories', 'timeline_events'
  ] LOOP
    EXECUTE format(
      'CREATE TRIGGER keep_saved_time BEFORE INSERT OR UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.keep_saved_time()',
      target
    );
  END LOOP;
END;
$$;

-- 4. A stored file stays for as long as a record uses it, and a memory stays with its own file.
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
    NEW.storage_path := OLD.storage_path;
    NEW.web_storage_path := OLD.web_storage_path;
    NEW.thumb_storage_path := OLD.thumb_storage_path;
  ELSIF TG_ARGV[0] = 'oral_histories' THEN
    NEW.created_by := OLD.created_by;
    NEW.contributor_id := OLD.contributor_id;
  END IF;
  RETURN NEW;
END;
$$;

CREATE FUNCTION public.heritage_file_in_use(path text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  -- Anyone without a role in the family is told "in use", so this reveals nothing to them.
  SELECT NOT public.has_family_access(public.storage_path_family_id(path), 'viewer')
    OR EXISTS (
      SELECT 1 FROM public.media
       WHERE family_id = public.storage_path_family_id(path)
         AND path IN (web_storage_path, thumb_storage_path)
    )
    OR EXISTS (
      SELECT 1 FROM public.persons
       WHERE family_id = public.storage_path_family_id(path) AND avatar_storage_path = path
    )
    OR EXISTS (
      SELECT 1 FROM public.families
       WHERE id = public.storage_path_family_id(path) AND cover_storage_path = path
    )
$$;
REVOKE EXECUTE ON FUNCTION public.heritage_file_in_use(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.heritage_file_in_use(text) TO authenticated, service_role;

DROP POLICY "Owners delete any and editors delete own heritage media files" ON storage.objects;
CREATE POLICY "Owners delete any and editors delete own unused heritage files" ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'heritage-media'
    AND (
      public.has_family_access(public.storage_path_family_id(name), 'owner')
      OR (
        owner = (SELECT auth.uid())
        AND public.has_family_access(public.storage_path_family_id(name), 'editor')
        AND NOT public.heritage_file_in_use(name)
      )
      OR public.storage_path_profile_id(name) = (SELECT auth.uid())
    )
  );
-- The app never moves or replaces a stored file, and doing so would lose it just as deleting would.
DROP POLICY "Family editors update heritage media files" ON storage.objects;

-- 5. No shareable links: they keep working for anyone after access is removed. Files are only
-- opened by a signed-in request, which checks the person's current role.
CREATE POLICY "Heritage files are opened only while signed in" ON storage.objects
  AS RESTRICTIVE FOR SELECT TO authenticated
  USING (
    bucket_id <> 'heritage-media'
    OR storage.allow_any_operation(ARRAY[
      'object.get_authenticated', 'object.upload', 'object.delete', 'object.delete_many'
    ])
  );