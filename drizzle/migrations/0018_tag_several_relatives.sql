-- The save functions take any number of tagged relatives, and a recording its storyteller, as
-- trailing optional inputs, so calls that still send one person keep working.

DROP FUNCTION public.save_timeline_event(uuid, text, text, date, text, text, uuid, smallint, smallint, smallint, text);
CREATE FUNCTION public.save_timeline_event(
  p_family_id uuid, p_title text, p_event_type text, p_event_date date DEFAULT NULL,
  p_description text DEFAULT '', p_location text DEFAULT '', p_person_id uuid DEFAULT NULL,
  p_event_year smallint DEFAULT NULL, p_event_month smallint DEFAULT NULL, p_event_day smallint DEFAULT NULL,
  p_date_precision text DEFAULT 'unknown', p_person_ids uuid[] DEFAULT '{}'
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
  INSERT INTO public.timeline_event_persons (family_id, timeline_event_id, person_id)
    SELECT DISTINCT p_family_id, new_event_id, tagged.id
      FROM unnest(array_append(p_person_ids, p_person_id)) AS tagged(id) WHERE tagged.id IS NOT NULL;
  RETURN new_event_id;
END;
$function$;

DROP FUNCTION public.save_memory(uuid, text, text, text, text, bigint, text, uuid, uuid, date, text, smallint, smallint, smallint, text);
CREATE FUNCTION public.save_memory(
  p_family_id uuid, p_media_type text, p_storage_path text, p_title text, p_mime_type text, p_file_size_bytes bigint,
  p_caption text DEFAULT '', p_person_id uuid DEFAULT NULL, p_album_id uuid DEFAULT NULL, p_event_date date DEFAULT NULL,
  p_thumb_storage_path text DEFAULT NULL,
  p_event_year smallint DEFAULT NULL, p_event_month smallint DEFAULT NULL, p_event_day smallint DEFAULT NULL,
  p_date_precision text DEFAULT 'unknown',
  -- Everyone in the photo, or mentioned in the recording.
  p_person_ids uuid[] DEFAULT '{}',
  -- Who tells the story in a recording. They count as mentioned only when they are also tagged.
  p_storyteller_person_id uuid DEFAULT NULL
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
  INSERT INTO public.media_person_tags (family_id, media_id, person_id)
    SELECT DISTINCT p_family_id, new_media_id, tagged.id
      FROM unnest(array_append(p_person_ids, p_person_id)) AS tagged(id) WHERE tagged.id IS NOT NULL;
  IF p_media_type = 'audio' THEN
    INSERT INTO public.oral_histories (family_id, media_id, title, summary, storyteller_person_id, era_year, era_month, era_day, date_precision_code, created_by)
    VALUES (p_family_id, new_media_id, p_title, btrim(COALESCE(p_caption, '')), p_storyteller_person_id,
      p_event_year, p_event_month, p_event_day, COALESCE(p_date_precision, 'unknown'), auth.uid())
    RETURNING id INTO new_history_id;
    INSERT INTO public.oral_history_persons (family_id, oral_history_id, person_id)
      SELECT DISTINCT p_family_id, new_history_id, tagged.id
        FROM unnest(array_append(p_person_ids, p_person_id)) AS tagged(id) WHERE tagged.id IS NOT NULL;
  END IF;
  RETURN new_media_id;
END;
$function$;

REVOKE ALL ON FUNCTION
  public.save_timeline_event(uuid, text, text, date, text, text, uuid, smallint, smallint, smallint, text, uuid[]),
  public.save_memory(uuid, text, text, text, text, bigint, text, uuid, uuid, date, text, smallint, smallint, smallint, text, uuid[], uuid)
FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION
  public.save_timeline_event(uuid, text, text, date, text, text, uuid, smallint, smallint, smallint, text, uuid[]),
  public.save_memory(uuid, text, text, text, text, bigint, text, uuid, uuid, date, text, smallint, smallint, smallint, text, uuid[], uuid)
TO authenticated, service_role;

NOTIFY pgrst, 'reload schema';