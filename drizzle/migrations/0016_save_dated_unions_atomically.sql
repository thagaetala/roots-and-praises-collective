CREATE FUNCTION public.save_union(p_family_id uuid, p_first_person_id uuid, p_second_person_id uuid, p_union_id uuid DEFAULT NULL, p_union_type text DEFAULT NULL, p_status text DEFAULT 'current', p_certainty text DEFAULT 'confirmed', p_notes text DEFAULT '', p_start_year smallint DEFAULT NULL, p_end_year smallint DEFAULT NULL) RETURNS uuid LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
DECLARE saved_id uuid;
BEGIN
 IF p_first_person_id IS NULL OR p_second_person_id IS NULL OR p_first_person_id = p_second_person_id THEN
  RAISE EXCEPTION 'Choose two different family members.' USING ERRCODE = '23514';
 END IF;
 IF p_start_year IS NOT NULL AND (p_start_year < 1 OR p_start_year > 9999) OR p_end_year IS NOT NULL AND (p_end_year < 1 OR p_end_year > 9999) OR p_start_year IS NOT NULL AND p_end_year IS NOT NULL AND p_end_year < p_start_year THEN
  RAISE EXCEPTION 'The end year cannot be before the start year. Use years from 1 to 9999.' USING ERRCODE = '23514';
 END IF;
 IF p_union_id IS NULL THEN
  saved_id := public.create_union(p_family_id, p_first_person_id, p_second_person_id, p_union_type, p_status, p_certainty, COALESCE(p_notes, ''));
 ELSE
  IF NOT EXISTS (SELECT 1 FROM public.union_partners WHERE family_id = p_family_id AND union_id = p_union_id AND person_id = p_first_person_id) OR NOT EXISTS (SELECT 1 FROM public.union_partners WHERE family_id = p_family_id AND union_id = p_union_id AND person_id = p_second_person_id) THEN
   RAISE EXCEPTION 'This connection was not saved. Please reload and try again.' USING ERRCODE = '42501';
  END IF;
  saved_id := p_union_id;
 END IF;
 UPDATE public.unions SET union_type_code = p_union_type, status_code = p_status, certainty_code = p_certainty, notes = COALESCE(p_notes, ''), start_year = p_start_year, end_year = p_end_year WHERE id = saved_id AND family_id = p_family_id;
 IF NOT FOUND THEN RAISE EXCEPTION 'This connection was not saved. Please reload and try again.' USING ERRCODE = '42501'; END IF;
 RETURN saved_id;
END;
$$;
REVOKE ALL ON FUNCTION public.save_union(uuid, uuid, uuid, uuid, text, text, text, text, smallint, smallint) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_union(uuid, uuid, uuid, uuid, text, text, text, text, smallint, smallint) TO authenticated, service_role;