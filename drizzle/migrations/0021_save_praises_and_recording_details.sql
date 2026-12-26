-- "Documented" says what the source is.
UPDATE public.source_types SET label = 'Documented record' WHERE code = 'documented';

-- Saves a praise, with the recording of it when there is a new one, as one step.
CREATE FUNCTION public.save_praise(
  p_family_id uuid,
  -- Only the details given are changed.
  p_praise jsonb,
  p_praise_id uuid DEFAULT NULL,
  -- A recording that was just stored: {"storage_path", "mime_type", "file_size_bytes"}. One the
  -- family already has is given as "audio_media_id" in p_praise instead.
  p_recitation jsonb DEFAULT NULL
) RETURNS uuid
LANGUAGE plpgsql SECURITY INVOKER
SET search_path = public
AS $function$
DECLARE
  praise public.praise_poetry;
  saved_id uuid;
BEGIN
  IF p_praise_id IS NULL THEN
    praise := jsonb_populate_record(jsonb_populate_record(NULL::public.praise_poetry,
      '{"title":"","poetry_type":"clan_praises","vernacular_text":"","translation_text":"","source_type_code":"family_memory"}'::jsonb), p_praise);
  ELSE
    SELECT * INTO praise FROM public.praise_poetry WHERE id = p_praise_id AND family_id = p_family_id;
    praise := jsonb_populate_record(praise, p_praise);
  END IF;
  praise.title := btrim(COALESCE(praise.title, ''));
  praise.reciter_label := NULLIF(btrim(praise.reciter_label), '');
  IF praise.title = '' OR btrim(COALESCE(praise.vernacular_text, '')) = '' THEN
    RAISE EXCEPTION 'A praise needs a name and its words' USING ERRCODE = '23514';
  END IF;

  IF p_recitation IS NOT NULL THEN
    INSERT INTO public.media (family_id, media_type, mime_type, file_size_bytes, web_storage_path, caption, uploaded_by)
    VALUES (p_family_id, 'audio', p_recitation ->> 'mime_type', (p_recitation ->> 'file_size_bytes')::bigint,
      p_recitation ->> 'storage_path', praise.title, auth.uid())
    RETURNING id INTO praise.audio_media_id;
  END IF;

  IF p_praise_id IS NULL THEN
    INSERT INTO public.praise_poetry (family_id, title, poetry_type, vernacular_text, translation_text, language_code,
      source_type_code, clan_profile_id, reciter_person_id, reciter_label, audio_media_id, created_by)
    VALUES (p_family_id, praise.title, praise.poetry_type, praise.vernacular_text, praise.translation_text, praise.language_code,
      praise.source_type_code, praise.clan_profile_id, praise.reciter_person_id, praise.reciter_label, praise.audio_media_id, auth.uid())
    RETURNING id INTO saved_id;
  ELSE
    UPDATE public.praise_poetry SET title = praise.title, poetry_type = praise.poetry_type,
      vernacular_text = praise.vernacular_text, translation_text = praise.translation_text, language_code = praise.language_code,
      source_type_code = praise.source_type_code, clan_profile_id = praise.clan_profile_id,
      reciter_person_id = praise.reciter_person_id, reciter_label = praise.reciter_label, audio_media_id = praise.audio_media_id
    WHERE id = p_praise_id AND family_id = p_family_id
    RETURNING id INTO saved_id;
    IF saved_id IS NULL THEN
      RAISE EXCEPTION 'This praise was not saved' USING ERRCODE = '42501';
    END IF;
  END IF;
  RETURN saved_id;
END;
$function$;

-- A recording's own details arrive with it, as a trailing optional input, so calls without them
-- keep working.
DROP FUNCTION public.save_memory(uuid, text, text, text, text, bigint, text, uuid, uuid, date, text, smallint, smallint, smallint, text, uuid[], uuid);
CREATE FUNCTION public.save_memory(
  p_family_id uuid, p_media_type text, p_storage_path text, p_title text, p_mime_type text, p_file_size_bytes bigint,
  p_caption text DEFAULT '', p_person_id uuid DEFAULT NULL, p_album_id uuid DEFAULT NULL, p_event_date date DEFAULT NULL,
  p_thumb_storage_path text DEFAULT NULL,
  p_event_year smallint DEFAULT NULL, p_event_month smallint DEFAULT NULL, p_event_day smallint DEFAULT NULL,
  p_date_precision text DEFAULT 'unknown',
  -- Everyone in the photo, or mentioned in the recording.
  p_person_ids uuid[] DEFAULT '{}',
  -- Who tells the story in a recording. They count as mentioned only when they are also tagged.
  p_storyteller_person_id uuid DEFAULT NULL,
  -- What only a recording has: {"summary", "transcript", "language_code", "source_type_code",
  -- "recorded_location"}. Without it the caption is also the summary, as before.
  p_history jsonb DEFAULT NULL
) RETURNS uuid
LANGUAGE plpgsql SECURITY INVOKER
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
    INSERT INTO public.oral_histories (family_id, media_id, title, summary, transcript, language_code, source_type_code, recorded_location,
      storyteller_person_id, era_year, era_month, era_day, date_precision_code, created_by)
    VALUES (p_family_id, new_media_id, p_title,
      btrim(CASE WHEN p_history IS NULL THEN COALESCE(p_caption, '') ELSE COALESCE(p_history ->> 'summary', '') END),
      btrim(COALESCE(p_history ->> 'transcript', '')), NULLIF(p_history ->> 'language_code', ''),
      COALESCE(NULLIF(p_history ->> 'source_type_code', ''), 'family_memory'), btrim(COALESCE(p_history ->> 'recorded_location', '')),
      p_storyteller_person_id, p_event_year, p_event_month, p_event_day, COALESCE(p_date_precision, 'unknown'), auth.uid())
    RETURNING id INTO new_history_id;
    INSERT INTO public.oral_history_persons (family_id, oral_history_id, person_id)
      SELECT DISTINCT p_family_id, new_history_id, tagged.id
        FROM unnest(array_append(p_person_ids, p_person_id)) AS tagged(id) WHERE tagged.id IS NOT NULL;
  END IF;
  RETURN new_media_id;
END;
$function$;

REVOKE ALL ON FUNCTION
  public.save_praise(uuid, jsonb, uuid, jsonb),
  public.save_memory(uuid, text, text, text, text, bigint, text, uuid, uuid, date, text, smallint, smallint, smallint, text, uuid[], uuid, jsonb)
FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION
  public.save_praise(uuid, jsonb, uuid, jsonb),
  public.save_memory(uuid, text, text, text, text, bigint, text, uuid, uuid, date, text, smallint, smallint, smallint, text, uuid[], uuid, jsonb)
TO authenticated, service_role;

NOTIFY pgrst, 'reload schema';