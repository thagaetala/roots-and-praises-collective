-- Same function with one more optional argument, so existing calls keep working.
DROP FUNCTION public.save_memory(uuid, text, text, text, text, bigint, text, uuid, uuid, date);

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
  p_event_date date DEFAULT NULL,
  p_thumb_storage_path text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  new_media_id uuid;
  new_history_id uuid;
BEGIN
  INSERT INTO public.media (family_id, album_id, media_type, mime_type, file_size_bytes, web_storage_path, thumb_storage_path, caption, event_year, event_month, event_day, uploaded_by)
  VALUES (p_family_id, p_album_id, p_media_type, p_mime_type, p_file_size_bytes, p_storage_path, p_thumb_storage_path, btrim(COALESCE(p_caption, '')),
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

REVOKE EXECUTE ON FUNCTION public.save_memory(uuid, text, text, text, text, bigint, text, uuid, uuid, date, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_memory(uuid, text, text, text, text, bigint, text, uuid, uuid, date, text) TO authenticated, service_role;