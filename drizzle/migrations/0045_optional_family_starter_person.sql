CREATE OR REPLACE FUNCTION public.create_family_space(p_surname text, p_self_name text, p_motto text DEFAULT '', p_description text DEFAULT '', p_country_code text DEFAULT 'ZA', p_birth_date date DEFAULT NULL, p_birth_place text DEFAULT '', p_birth_year smallint DEFAULT NULL, p_birth_month smallint DEFAULT NULL, p_birth_day smallint DEFAULT NULL, p_birth_precision text DEFAULT 'unknown') RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE current_user_id uuid := auth.uid(); new_family_id uuid; new_person_id uuid;
BEGIN
 IF current_user_id IS NULL THEN RAISE EXCEPTION 'A signed-in account is required to create a family' USING ERRCODE='42501'; END IF;
 IF btrim(COALESCE(p_surname,''))='' THEN RAISE EXCEPTION 'A family name is required' USING ERRCODE='22023'; END IF;
 PERFORM public.ensure_own_profile();
 INSERT INTO public.families(created_by,surname,motto,description,country_code) VALUES(current_user_id,btrim(p_surname),btrim(COALESCE(p_motto,'')),btrim(COALESCE(p_description,'')),COALESCE(p_country_code,'ZA')) RETURNING id INTO new_family_id;
 IF btrim(COALESCE(p_self_name,''))<>'' THEN
  IF p_birth_year IS NULL THEN p_birth_year:=extract(year FROM p_birth_date); p_birth_month:=extract(month FROM p_birth_date); p_birth_day:=extract(day FROM p_birth_date); END IF;
  INSERT INTO public.persons(family_id,full_name,surname,birth_year,birth_month,birth_day,birth_precision_code,birth_place) VALUES(new_family_id,btrim(p_self_name),btrim(p_surname),p_birth_year,p_birth_month,p_birth_day,COALESCE(p_birth_precision,'unknown'),btrim(COALESCE(p_birth_place,''))) RETURNING id INTO new_person_id;
 END IF;
 INSERT INTO public.family_roles(family_id,user_id,role,person_id) VALUES(new_family_id,current_user_id,'owner',new_person_id);
 RETURN new_family_id;
END; $$;
CREATE OR REPLACE FUNCTION public.create_family_space(p_surname text,p_motto text,p_description text,p_self_name text,p_birth_date date DEFAULT NULL,p_home_village text DEFAULT '') RETURNS uuid LANGUAGE sql SECURITY DEFINER SET search_path TO 'public' AS $$ SELECT public.create_family_space(p_surname=>p_surname,p_self_name=>p_self_name,p_motto=>p_motto,p_description=>p_description,p_country_code=>'ZA',p_birth_date=>p_birth_date,p_birth_place=>p_home_village); $$;
-- Required discriminator keeps old RPC calls unambiguous; the original signatures retain their defaults.
CREATE OR REPLACE FUNCTION public.create_family_space(p_surname text,p_self_name text,p_create_self boolean,p_self_details jsonb DEFAULT '{}',p_motto text DEFAULT '',p_description text DEFAULT '',p_country_code text DEFAULT 'ZA',p_birth_place text DEFAULT '',p_birth_year smallint DEFAULT NULL,p_birth_month smallint DEFAULT NULL,p_birth_day smallint DEFAULT NULL,p_birth_precision text DEFAULT 'unknown') RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE family_id uuid; person_id uuid; details jsonb;
BEGIN
 family_id:=public.create_family_space(p_surname=>p_surname,p_self_name=>CASE WHEN p_create_self THEN p_self_name ELSE NULL END,p_motto=>p_motto,p_description=>p_description,p_country_code=>p_country_code,p_birth_place=>p_birth_place,p_birth_year=>p_birth_year,p_birth_month=>p_birth_month,p_birth_day=>p_birth_day,p_birth_precision=>p_birth_precision);
 SELECT r.person_id INTO person_id FROM public.family_roles r WHERE r.family_id=create_family_space.family_id AND r.user_id=auth.uid();
 IF person_id IS NOT NULL THEN
  details:=jsonb_strip_nulls(jsonb_build_object('surname',p_self_details->>'surname','married_surname',p_self_details->>'married_surname','gender',p_self_details->>'gender','phone_number',p_self_details->>'phone_number','minor_override',p_self_details->'minor_override'));
  PERFORM public.save_person(family_id,details,person_id,p_clan_name=>COALESCE(p_self_details->>'clan_name',''));
 END IF;
 RETURN family_id;
END; $$;
REVOKE ALL ON FUNCTION public.create_family_space(text,text,boolean,jsonb,text,text,text,text,smallint,smallint,smallint,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.create_family_space(text,text,boolean,jsonb,text,text,text,text,smallint,smallint,smallint,text) TO authenticated,service_role;