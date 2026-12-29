CREATE OR REPLACE FUNCTION public.save_person(
 p_family_id uuid, p_person jsonb, p_person_id uuid DEFAULT NULL,
 p_clan_name text DEFAULT '', p_clan_affiliation_type text DEFAULT NULL,
 p_cultural_label text DEFAULT '', p_cultural_language text DEFAULT NULL,
 p_clans jsonb DEFAULT NULL, p_cultures jsonb DEFAULT NULL
) RETURNS uuid LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $function$
DECLARE person public.persons; saved_id uuid;
BEGIN
 IF p_person_id IS NULL THEN
  person := jsonb_populate_record(jsonb_populate_record(NULL::public.persons, '{"surname":"","maiden_surname":"","married_surname":"","praise_name":"","gender":"unspecified","is_living":true,"birth_place":"","resting_place":"","biography":""}'::jsonb), p_person);
  INSERT INTO public.persons (family_id, full_name, surname, maiden_surname, married_surname, praise_name, gender, is_living, minor_override, country_code,
   birth_year, birth_month, birth_day, birth_precision_code, death_year, death_month, death_day, death_precision_code,
   birth_place, resting_place, biography, avatar_storage_path)
  VALUES (p_family_id, person.full_name, person.surname, person.maiden_surname, person.married_surname, person.praise_name, person.gender, person.is_living, person.minor_override, person.country_code,
   person.birth_year, person.birth_month, person.birth_day, person.birth_precision_code, person.death_year, person.death_month, person.death_day, person.death_precision_code,
   person.birth_place, person.resting_place, person.biography, person.avatar_storage_path)
  RETURNING id INTO saved_id;
 ELSE
  SELECT * INTO person FROM public.persons WHERE id = p_person_id AND family_id = p_family_id;
  person := jsonb_populate_record(person, p_person);
  UPDATE public.persons SET full_name=person.full_name, surname=person.surname, maiden_surname=person.maiden_surname, married_surname=person.married_surname,
   praise_name=person.praise_name, gender=person.gender, is_living=person.is_living, minor_override=person.minor_override,
   country_code=person.country_code, birth_year=person.birth_year, birth_month=person.birth_month, birth_day=person.birth_day,
   birth_precision_code=person.birth_precision_code, death_year=person.death_year, death_month=person.death_month,
   death_day=person.death_day, death_precision_code=person.death_precision_code, birth_place=person.birth_place,
   resting_place=person.resting_place, biography=person.biography, avatar_storage_path=person.avatar_storage_path
  WHERE id=p_person_id AND family_id=p_family_id RETURNING id INTO saved_id;
  IF saved_id IS NULL THEN RAISE EXCEPTION 'This person was not saved' USING ERRCODE='42501'; END IF;
 END IF;
 IF p_clans IS NULL AND p_cultures IS NULL THEN
  PERFORM public.set_person_affiliations(p_family_id,saved_id,p_clan_name,p_clan_affiliation_type,p_cultural_label,p_cultural_language);
 ELSE
  PERFORM public.set_all_person_affiliations(p_family_id,saved_id,p_clans,p_cultures);
 END IF;
 RETURN saved_id;
END; $function$;