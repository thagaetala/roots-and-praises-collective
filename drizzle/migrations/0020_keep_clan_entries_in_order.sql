-- Spellings, clans and identities saved together stay in the order they were given, however fast
-- they are written.

CREATE OR REPLACE FUNCTION public.save_clan(
  p_family_id uuid,
  -- Only the details given are changed.
  p_clan jsonb,
  p_clan_id uuid DEFAULT NULL,
  -- Every spelling the clan should have; leave out to keep the saved ones.
  p_surname_variants text[] DEFAULT NULL
) RETURNS uuid
LANGUAGE plpgsql SECURITY INVOKER
SET search_path = public
AS $function$
DECLARE
  clan public.clan_profiles;
  saved_id uuid;
BEGIN
  IF p_clan_id IS NULL THEN
    clan := jsonb_populate_record(jsonb_populate_record(NULL::public.clan_profiles,
      '{"clan_name":"","clan_branch":"","totem":"","ancestral_village":"","province":"","traditional_leadership":"","origin_story":""}'::jsonb), p_clan);
  ELSE
    SELECT * INTO clan FROM public.clan_profiles WHERE id = p_clan_id AND family_id = p_family_id;
    clan := jsonb_populate_record(clan, p_clan);
  END IF;
  IF btrim(COALESCE(clan.clan_name, '')) = '' THEN
    RAISE EXCEPTION 'A clan needs a name' USING ERRCODE = '23514';
  END IF;

  IF p_clan_id IS NULL THEN
    INSERT INTO public.clan_profiles (family_id, clan_name, clan_branch, totem, ancestral_village, province, traditional_leadership, language_code, origin_story)
    VALUES (p_family_id, btrim(clan.clan_name), clan.clan_branch, clan.totem, clan.ancestral_village, clan.province, clan.traditional_leadership, clan.language_code, clan.origin_story)
    RETURNING id INTO saved_id;
  ELSE
    UPDATE public.clan_profiles SET clan_name = btrim(clan.clan_name), clan_branch = clan.clan_branch, totem = clan.totem,
      ancestral_village = clan.ancestral_village, province = clan.province, traditional_leadership = clan.traditional_leadership,
      language_code = clan.language_code, origin_story = clan.origin_story
    WHERE id = p_clan_id AND family_id = p_family_id
    RETURNING id INTO saved_id;
    IF saved_id IS NULL THEN
      RAISE EXCEPTION 'This clan was not saved' USING ERRCODE = '42501';
    END IF;
  END IF;

  IF p_surname_variants IS NOT NULL THEN
    DELETE FROM public.clan_surname_variants
     WHERE clan_profile_id = saved_id AND surname_variant <> ALL (SELECT btrim(given) FROM unnest(p_surname_variants) AS given);
    -- The same spelling in other capitals is not another variant. Each gets its own time, so they
    -- stay in the order they were given.
    INSERT INTO public.clan_surname_variants (family_id, clan_profile_id, surname_variant, created_at)
      SELECT p_family_id, saved_id, wanted.spelling, now() + wanted.position * interval '1 microsecond'
        FROM (SELECT DISTINCT ON (lower(btrim(given))) btrim(given) AS spelling, position
                FROM unnest(p_surname_variants) WITH ORDINALITY AS list(given, position)
               WHERE btrim(given) <> '' ORDER BY lower(btrim(given)), position) AS wanted
       WHERE NOT EXISTS (SELECT 1 FROM public.clan_surname_variants AS v
                          WHERE v.clan_profile_id = saved_id AND lower(v.surname_variant) = lower(wanted.spelling));
  END IF;
  RETURN saved_id;
END;
$function$;

CREATE OR REPLACE FUNCTION public.set_all_person_affiliations(
  p_family_id uuid,
  p_person_id uuid,
  -- [{"clan_profile_id" or "clan_name", "affiliation_type_code"}]; a name the family does not have yet becomes a clan.
  p_clans jsonb,
  -- [{"affiliation_label", "language_code"}], in the family's own words.
  p_cultures jsonb
) RETURNS void
LANGUAGE plpgsql SECURITY INVOKER
SET search_path = public
AS $function$
DECLARE
  entry jsonb;
  wanted_clan uuid;
  wanted_name text;
  wanted_code text;
  link_id uuid;
  kept uuid[];
  -- Each new entry gets its own time, so they stay in the order they were given.
  added_at timestamptz := now();
BEGIN
  IF p_clans IS NOT NULL THEN
    kept := '{}';
    FOR entry IN SELECT value FROM jsonb_array_elements(p_clans) LOOP
      wanted_clan := NULLIF(entry ->> 'clan_profile_id', '')::uuid;
      wanted_code := NULLIF(entry ->> 'affiliation_type_code', '');
      IF wanted_clan IS NULL THEN
        wanted_name := btrim(COALESCE(entry ->> 'clan_name', ''));
        CONTINUE WHEN wanted_name = '';
        SELECT id INTO wanted_clan FROM public.clan_profiles
         WHERE family_id = p_family_id AND lower(btrim(clan_name)) = lower(wanted_name) ORDER BY created_at, id LIMIT 1;
        IF wanted_clan IS NULL THEN
          INSERT INTO public.clan_profiles (family_id, clan_name) VALUES (p_family_id, wanted_name) RETURNING id INTO wanted_clan;
        END IF;
      END IF;
      SELECT id INTO link_id FROM public.person_clan_affiliations
       WHERE person_id = p_person_id AND clan_profile_id = wanted_clan AND affiliation_type_code IS NOT DISTINCT FROM wanted_code;
      IF link_id IS NULL THEN
        added_at := added_at + interval '1 microsecond';
        INSERT INTO public.person_clan_affiliations (family_id, person_id, clan_profile_id, affiliation_type_code, created_at)
        VALUES (p_family_id, p_person_id, wanted_clan, wanted_code, added_at) RETURNING id INTO link_id;
      END IF;
      kept := kept || link_id;
    END LOOP;
    DELETE FROM public.person_clan_affiliations WHERE family_id = p_family_id AND person_id = p_person_id AND id <> ALL (kept);
  END IF;

  IF p_cultures IS NOT NULL THEN
    kept := '{}';
    FOR entry IN SELECT value FROM jsonb_array_elements(p_cultures) LOOP
      wanted_name := btrim(COALESCE(entry ->> 'affiliation_label', ''));
      wanted_code := NULLIF(entry ->> 'language_code', '');
      CONTINUE WHEN wanted_name = '';
      SELECT id INTO link_id FROM public.person_cultural_affiliations
       WHERE person_id = p_person_id AND lower(affiliation_label) = lower(wanted_name) ORDER BY created_at, id LIMIT 1;
      IF link_id IS NULL THEN
        added_at := added_at + interval '1 microsecond';
        INSERT INTO public.person_cultural_affiliations (family_id, person_id, affiliation_label, language_code, created_at)
        VALUES (p_family_id, p_person_id, wanted_name, wanted_code, added_at) RETURNING id INTO link_id;
      ELSE
        UPDATE public.person_cultural_affiliations SET affiliation_label = wanted_name, language_code = wanted_code
         WHERE id = link_id AND (affiliation_label, language_code) IS DISTINCT FROM (wanted_name, wanted_code);
      END IF;
      kept := kept || link_id;
    END LOOP;
    DELETE FROM public.person_cultural_affiliations WHERE family_id = p_family_id AND person_id = p_person_id AND id <> ALL (kept);
  END IF;
END;
$function$;

