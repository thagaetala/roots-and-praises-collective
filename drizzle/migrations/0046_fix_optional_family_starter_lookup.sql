CREATE OR REPLACE FUNCTION public.create_family_space(p_surname text,p_self_name text,p_create_self boolean,p_self_details jsonb DEFAULT '{}',p_motto text DEFAULT '',p_description text DEFAULT '',p_country_code text DEFAULT 'ZA',p_birth_place text DEFAULT '',p_birth_year smallint DEFAULT NULL,p_birth_month smallint DEFAULT NULL,p_birth_day smallint DEFAULT NULL,p_birth_precision text DEFAULT 'unknown') RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_family_id uuid; v_person_id uuid; details jsonb;
BEGIN
 v_family_id:=public.create_family_space(p_surname=>p_surname,p_self_name=>CASE WHEN p_create_self THEN p_self_name ELSE NULL END,p_motto=>p_motto,p_description=>p_description,p_country_code=>p_country_code,p_birth_place=>p_birth_place,p_birth_year=>p_birth_year,p_birth_month=>p_birth_month,p_birth_day=>p_birth_day,p_birth_precision=>p_birth_precision);
 SELECT r.person_id INTO v_person_id FROM public.family_roles r WHERE r.family_id=v_family_id AND r.user_id=auth.uid();
 IF v_person_id IS NOT NULL THEN
  details:=jsonb_strip_nulls(jsonb_build_object('surname',p_self_details->>'surname','married_surname',p_self_details->>'married_surname','gender',p_self_details->>'gender','phone_number',p_self_details->>'phone_number','minor_override',p_self_details->'minor_override'));
  PERFORM public.save_person(v_family_id,details,v_person_id,p_clan_name=>COALESCE(p_self_details->>'clan_name',''));
 END IF;
 RETURN v_family_id;
END; $$;