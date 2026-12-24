-- Rollback:
--   DROP FUNCTION public.create_family_space(text, text, text, text, date, text);
--   DROP FUNCTION public.save_audio_memory(uuid, text, text, text, uuid, uuid, date);
--   DROP POLICY "Owners delete any and editors delete own heritage media files" ON storage.objects;
--   CREATE POLICY "Family owners delete heritage media files" ON storage.objects FOR DELETE TO authenticated
--     USING (bucket_id = 'heritage-media' AND public.has_family_access(public.storage_path_family_id(name), 'owner'));

CREATE OR REPLACE FUNCTION public.create_family_space(
  p_surname text,
  p_motto text,
  p_description text,
  p_self_name text,
  p_birth_date date DEFAULT NULL,
  p_home_village text DEFAULT ''
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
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

  INSERT INTO public.families (created_by, surname, motto, description)
  VALUES (
    current_user_id,
    btrim(p_surname),
    btrim(COALESCE(p_motto, '')),
    btrim(COALESCE(p_description, ''))
  )
  RETURNING id INTO new_family_id;

  INSERT INTO public.family_roles (family_id, user_id, role)
  VALUES (new_family_id, current_user_id, 'owner');

  INSERT INTO public.persons (family_id, full_name, surname, birth_date, home_village)
  VALUES (
    new_family_id,
    btrim(p_self_name),
    btrim(p_surname),
    p_birth_date,
    btrim(COALESCE(p_home_village, ''))
  );

  RETURN new_family_id;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.create_family_space(text, text, text, text, date, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_family_space(text, text, text, text, date, text) TO authenticated, service_role;

-- Runs with the caller's own access: the existing insert policies on media and oral_histories decide.
-- Editors cannot delete media rows, so the pair is saved in one transaction instead of undone afterwards.
CREATE OR REPLACE FUNCTION public.save_audio_memory(
  p_family_id uuid,
  p_storage_path text,
  p_title text,
  p_caption text DEFAULT '',
  p_person_id uuid DEFAULT NULL,
  p_album_id uuid DEFAULT NULL,
  p_recording_date date DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
DECLARE
  new_media_id uuid;
BEGIN
  INSERT INTO public.media (
    family_id, album_id, person_id, title, description, media_type,
    storage_path, caption, recording_date, contributor_id
  )
  VALUES (
    p_family_id, p_album_id, p_person_id, p_title, COALESCE(p_caption, ''), 'audio',
    p_storage_path, COALESCE(p_caption, ''), p_recording_date, auth.uid()
  )
  RETURNING id INTO new_media_id;

  INSERT INTO public.oral_histories (
    family_id, media_id, person_id, title, description, contributor_id, recording_date
  )
  VALUES (
    p_family_id, new_media_id, p_person_id, p_title, COALESCE(p_caption, ''), auth.uid(), p_recording_date
  );

  RETURN new_media_id;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.save_audio_memory(uuid, text, text, text, uuid, uuid, date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_audio_memory(uuid, text, text, text, uuid, uuid, date) TO authenticated, service_role;

DROP POLICY IF EXISTS "Family owners delete heritage media files" ON storage.objects;
CREATE POLICY "Owners delete any and editors delete own heritage media files" ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'heritage-media'
    AND (
      public.has_family_access(public.storage_path_family_id(name), 'owner')
      OR (
        owner = (SELECT auth.uid())
        AND public.has_family_access(public.storage_path_family_id(name), 'editor')
      )
    )
  );