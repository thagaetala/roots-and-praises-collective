-- Each save function gains the parts of a partly known date as trailing optional inputs, so calls
-- that still send one full calendar date keep working. A year given on its own wins over that date.

DROP FUNCTION public.save_timeline_event(uuid, text, text, date, text, text, uuid);
CREATE FUNCTION public.save_timeline_event(
  p_family_id uuid, p_title text, p_event_type text, p_event_date date DEFAULT NULL,
  p_description text DEFAULT '', p_location text DEFAULT '', p_person_id uuid DEFAULT NULL,
  p_event_year smallint DEFAULT NULL, p_event_month smallint DEFAULT NULL, p_event_day smallint DEFAULT NULL,
  p_date_precision text DEFAULT 'unknown'
) RETURNS uuid
LANGUAGE plpgsql
SET search_path = public
AS $function$
DECLARE
  new_event_id uuid;
BEGIN
  IF p_event_year IS NULL THEN
    p_event_year := extract(year FROM p_event_date);
    p_event_month := extract(month FROM p_event_date);
    p_event_day := extract(day FROM p_event_date);
  END IF;
  INSERT INTO public.timeline_events (family_id, title, event_type, description, location, event_year, event_month, event_day, date_precision_code, created_by)
  VALUES (p_family_id, p_title, p_event_type, COALESCE(p_description, ''), COALESCE(p_location, ''),
    p_event_year, p_event_month, p_event_day, COALESCE(p_date_precision, 'unknown'), auth.uid())
  RETURNING id INTO new_event_id;
  IF p_person_id IS NOT NULL THEN
    INSERT INTO public.timeline_event_persons (family_id, timeline_event_id, person_id) VALUES (p_family_id, new_event_id, p_person_id);
  END IF;
  RETURN new_event_id;
END;
$function$;

DROP FUNCTION public.save_memory(uuid, text, text, text, text, bigint, text, uuid, uuid, date, text);
CREATE FUNCTION public.save_memory(
  p_family_id uuid, p_media_type text, p_storage_path text, p_title text, p_mime_type text, p_file_size_bytes bigint,
  p_caption text DEFAULT '', p_person_id uuid DEFAULT NULL, p_album_id uuid DEFAULT NULL, p_event_date date DEFAULT NULL,
  p_thumb_storage_path text DEFAULT NULL,
  p_event_year smallint DEFAULT NULL, p_event_month smallint DEFAULT NULL, p_event_day smallint DEFAULT NULL,
  p_date_precision text DEFAULT 'unknown'
) RETURNS uuid
LANGUAGE plpgsql
SET search_path = public
AS $function$
DECLARE
  new_media_id uuid;
  new_history_id uuid;
BEGIN
  IF p_event_year IS NULL THEN
    p_event_year := extract(year FROM p_event_date);
    p_event_month := extract(month FROM p_event_date);
    p_event_day := extract(day FROM p_event_date);
  END IF;
  INSERT INTO public.media (family_id, album_id, media_type, mime_type, file_size_bytes, web_storage_path, thumb_storage_path, caption, event_year, event_month, event_day, date_precision_code, uploaded_by)
  VALUES (p_family_id, p_album_id, p_media_type, p_mime_type, p_file_size_bytes, p_storage_path, p_thumb_storage_path, btrim(COALESCE(p_caption, '')),
    p_event_year, p_event_month, p_event_day, COALESCE(p_date_precision, 'unknown'), auth.uid())
  RETURNING id INTO new_media_id;
  IF p_person_id IS NOT NULL THEN
    INSERT INTO public.media_person_tags (family_id, media_id, person_id) VALUES (p_family_id, new_media_id, p_person_id);
  END IF;
  IF p_media_type = 'audio' THEN
    INSERT INTO public.oral_histories (family_id, media_id, title, summary, era_year, era_month, era_day, date_precision_code, created_by)
    VALUES (p_family_id, new_media_id, p_title, btrim(COALESCE(p_caption, '')),
      p_event_year, p_event_month, p_event_day, COALESCE(p_date_precision, 'unknown'), auth.uid())
    RETURNING id INTO new_history_id;
    IF p_person_id IS NOT NULL THEN
      INSERT INTO public.oral_history_persons (family_id, oral_history_id, person_id) VALUES (p_family_id, new_history_id, p_person_id);
    END IF;
  END IF;
  RETURN new_media_id;
END;
$function$;

DROP FUNCTION public.create_family_space(text, text, text, text, text, date, text);
CREATE FUNCTION public.create_family_space(
  p_surname text, p_self_name text, p_motto text DEFAULT '', p_description text DEFAULT '',
  p_country_code text DEFAULT 'ZA', p_birth_date date DEFAULT NULL, p_birth_place text DEFAULT '',
  p_birth_year smallint DEFAULT NULL, p_birth_month smallint DEFAULT NULL, p_birth_day smallint DEFAULT NULL,
  p_birth_precision text DEFAULT 'unknown'
) RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $function$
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
  IF p_birth_year IS NULL THEN
    p_birth_year := extract(year FROM p_birth_date);
    p_birth_month := extract(month FROM p_birth_date);
    p_birth_day := extract(day FROM p_birth_date);
  END IF;

  PERFORM public.ensure_own_profile();
  INSERT INTO public.families (created_by, surname, motto, description, country_code)
  VALUES (current_user_id, btrim(p_surname), btrim(COALESCE(p_motto, '')), btrim(COALESCE(p_description, '')), COALESCE(p_country_code, 'ZA'))
  RETURNING id INTO new_family_id;

  INSERT INTO public.family_roles (family_id, user_id, role) VALUES (new_family_id, current_user_id, 'owner');

  INSERT INTO public.persons (family_id, full_name, surname, birth_year, birth_month, birth_day, birth_precision_code, birth_place)
  VALUES (new_family_id, btrim(p_self_name), btrim(p_surname),
    p_birth_year, p_birth_month, p_birth_day, COALESCE(p_birth_precision, 'unknown'), btrim(COALESCE(p_birth_place, '')));

  RETURN new_family_id;
END;
$function$;

REVOKE ALL ON FUNCTION
  public.save_timeline_event(uuid, text, text, date, text, text, uuid, smallint, smallint, smallint, text),
  public.save_memory(uuid, text, text, text, text, bigint, text, uuid, uuid, date, text, smallint, smallint, smallint, text),
  public.create_family_space(text, text, text, text, text, date, text, smallint, smallint, smallint, text)
FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION
  public.save_timeline_event(uuid, text, text, date, text, text, uuid, smallint, smallint, smallint, text),
  public.save_memory(uuid, text, text, text, text, bigint, text, uuid, uuid, date, text, smallint, smallint, smallint, text),
  public.create_family_space(text, text, text, text, text, date, text, smallint, smallint, smallint, text)
TO authenticated, service_role;

NOTIFY pgrst, 'reload schema';