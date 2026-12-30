ALTER TABLE public.persons ADD COLUMN phone_number text NOT NULL DEFAULT '';
COMMENT ON COLUMN public.persons.phone_number IS 'Private contact number of a living relative, for family collaborators only. Never send it to AI or write it to GEDCOM files.';

-- The three functions below are unchanged apart from also carrying phone_number.
CREATE OR REPLACE FUNCTION public.save_person(p_family_id uuid, p_person jsonb, p_person_id uuid DEFAULT NULL::uuid, p_clan_name text DEFAULT ''::text, p_clan_affiliation_type text DEFAULT NULL::text, p_cultural_label text DEFAULT ''::text, p_cultural_language text DEFAULT NULL::text, p_clans jsonb DEFAULT NULL::jsonb, p_cultures jsonb DEFAULT NULL::jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE person public.persons; saved_id uuid;
BEGIN
 IF p_person_id IS NULL THEN
  person := jsonb_populate_record(jsonb_populate_record(NULL::public.persons, '{"surname":"","maiden_surname":"","married_surname":"","praise_name":"","gender":"unspecified","is_living":true,"birth_place":"","resting_place":"","biography":"","phone_number":""}'::jsonb), p_person);
  INSERT INTO public.persons (family_id, full_name, surname, maiden_surname, married_surname, praise_name, gender, is_living, minor_override, country_code,
   birth_year, birth_month, birth_day, birth_precision_code, death_year, death_month, death_day, death_precision_code,
   birth_place, resting_place, biography, avatar_storage_path, phone_number)
  VALUES (p_family_id, person.full_name, person.surname, person.maiden_surname, person.married_surname, person.praise_name, person.gender, person.is_living, person.minor_override, person.country_code,
   person.birth_year, person.birth_month, person.birth_day, person.birth_precision_code, person.death_year, person.death_month, person.death_day, person.death_precision_code,
   person.birth_place, person.resting_place, person.biography, person.avatar_storage_path, person.phone_number)
  RETURNING id INTO saved_id;
 ELSE
  SELECT * INTO person FROM public.persons WHERE id = p_person_id AND family_id = p_family_id;
  person := jsonb_populate_record(person, p_person);
  UPDATE public.persons SET full_name=person.full_name, surname=person.surname, maiden_surname=person.maiden_surname, married_surname=person.married_surname,
   praise_name=person.praise_name, gender=person.gender, is_living=person.is_living, minor_override=person.minor_override,
   country_code=person.country_code, birth_year=person.birth_year, birth_month=person.birth_month, birth_day=person.birth_day,
   birth_precision_code=person.birth_precision_code, death_year=person.death_year, death_month=person.death_month,
   death_day=person.death_day, death_precision_code=person.death_precision_code, birth_place=person.birth_place,
   resting_place=person.resting_place, biography=person.biography, avatar_storage_path=person.avatar_storage_path, phone_number=person.phone_number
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

CREATE OR REPLACE FUNCTION public.import_family_tree(p_family_id uuid, p_persons jsonb, p_relationships jsonb, p_replace_existing boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
 actor uuid := (SELECT auth.uid()); item jsonb; rel jsonb; ids jsonb := '{}'; saved uuid; a uuid; b uuid; u uuid;
 added integer:=0; skipped integer:=0; links_added integer:=0; unions_added integer:=0;
 couples jsonb:='{}'; group_key uuid; kind text; uid text; ref text;
BEGIN
 IF actor IS NULL THEN RAISE EXCEPTION 'Sign in before importing a tree.' USING ERRCODE='42501'; END IF;
 PERFORM 1 FROM public.families WHERE id=p_family_id AND deletion_started_at IS NULL FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'This family is unavailable.' USING ERRCODE='42501'; END IF;
 PERFORM 1 FROM public.family_roles WHERE family_id=p_family_id AND user_id=actor AND role IN ('owner','editor') FOR SHARE;
 IF NOT FOUND OR NOT public.has_family_access(p_family_id,'editor') THEN RAISE EXCEPTION 'Only Owners and Editors can import a tree.' USING ERRCODE='42501'; END IF;
 IF COALESCE(p_replace_existing,false) AND NOT public.has_family_access(p_family_id,'owner') THEN RAISE EXCEPTION 'Only Owners can replace a tree.' USING ERRCODE='42501'; END IF;
 IF jsonb_typeof(p_persons) IS DISTINCT FROM 'array' OR jsonb_typeof(p_relationships) IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'Import people and connections must be arrays.' USING ERRCODE='22023'; END IF;
 IF jsonb_array_length(p_persons)=0 OR jsonb_array_length(p_persons)>1500 OR jsonb_array_length(p_relationships)>4000 THEN RAISE EXCEPTION 'Import between 1 and 1500 people and at most 4000 connections.' USING ERRCODE='22023'; END IF;
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(p_persons) x WHERE jsonb_typeof(x) <> 'object' OR NULLIF(btrim(x->>'ref'),'') IS NULL OR length(x->>'ref')>200)
 OR EXISTS(SELECT 1 FROM jsonb_array_elements(p_persons) x GROUP BY x->>'ref' HAVING count(*)>1) THEN RAISE EXCEPTION 'Every imported person needs a distinct reference.' USING ERRCODE='22023'; END IF;
 IF COALESCE(p_replace_existing,false) THEN
  IF EXISTS(SELECT 1 FROM jsonb_array_elements(p_persons) x WHERE x->>'existing_person_id' IS NOT NULL) THEN RAISE EXCEPTION 'Replacement cannot reuse people from the old tree.' USING ERRCODE='22023'; END IF;
  IF EXISTS(SELECT 1 FROM public.media_person_tags WHERE family_id=p_family_id)
   OR EXISTS(SELECT 1 FROM public.oral_history_persons WHERE family_id=p_family_id)
   OR EXISTS(SELECT 1 FROM public.timeline_event_persons WHERE family_id=p_family_id)
   OR EXISTS(SELECT 1 FROM public.oral_histories WHERE family_id=p_family_id AND storyteller_person_id IS NOT NULL)
   OR EXISTS(SELECT 1 FROM public.praise_poetry WHERE family_id=p_family_id AND reciter_person_id IS NOT NULL)
   OR EXISTS(SELECT 1 FROM public.person_clan_affiliations WHERE family_id=p_family_id)
   OR EXISTS(SELECT 1 FROM public.person_cultural_affiliations WHERE family_id=p_family_id)
   OR EXISTS(SELECT 1 FROM public.persons WHERE family_id=p_family_id AND NULLIF(avatar_storage_path,'') IS NOT NULL)
  THEN RAISE EXCEPTION 'This tree has linked memories or identities. Keep the links by adding to this tree, or import into a new family.' USING ERRCODE='23514'; END IF;
  DELETE FROM public.parent_child_links WHERE family_id=p_family_id;
  DELETE FROM public.unions WHERE family_id=p_family_id;
  DELETE FROM public.persons WHERE family_id=p_family_id;
 END IF;
 FOR item IN SELECT value FROM jsonb_array_elements(p_persons) LOOP
  ref:=item->>'ref'; uid:=NULLIF(btrim(item->>'gedcom_uid'),''); saved:=NULL;
  IF length(uid)>500 THEN RAISE EXCEPTION 'An import identifier is too long.' USING ERRCODE='22023'; END IF;
  IF NULLIF(item->>'existing_person_id','') IS NOT NULL THEN
   SELECT id INTO saved FROM public.persons WHERE family_id=p_family_id AND id=(item->>'existing_person_id')::uuid;
   IF saved IS NULL THEN RAISE EXCEPTION 'A matched person does not belong to this family.' USING ERRCODE='42501'; END IF;
  ELSIF uid IS NOT NULL THEN
   SELECT id INTO saved FROM public.persons WHERE family_id=p_family_id AND gedcom_uid=uid;
  END IF;
  IF saved IS NULL THEN
   IF NULLIF(btrim(item->>'full_name'),'') IS NULL THEN RAISE EXCEPTION 'Every new person needs a name.' USING ERRCODE='22023'; END IF;
   INSERT INTO public.persons(family_id,gedcom_uid,full_name,surname,maiden_surname,married_surname,gender,biography,birth_place,resting_place,is_living,
    birth_year,birth_month,birth_day,birth_precision_code,death_year,death_month,death_day,death_precision_code,phone_number)
   VALUES(p_family_id,uid,btrim(item->>'full_name'),COALESCE(item->>'surname',''),COALESCE(item->>'maiden_surname',''),COALESCE(item->>'married_surname',''),COALESCE(item->>'gender','unspecified'),COALESCE(item->>'biography',''),COALESCE(item->>'birth_place',''),COALESCE(item->>'resting_place',''),COALESCE((item->>'is_living')::boolean,true),
    (item->>'birth_year')::smallint,(item->>'birth_month')::smallint,(item->>'birth_day')::smallint,COALESCE(item->>'birth_precision_code','unknown'),
    (item->>'death_year')::smallint,(item->>'death_month')::smallint,(item->>'death_day')::smallint,COALESCE(item->>'death_precision_code','unknown'),COALESCE(item->>'phone_number','')) RETURNING id INTO saved;
   added:=added+1;
  ELSE skipped:=skipped+1; END IF;
  ids:=ids || jsonb_build_object(ref,saved);
 END LOOP;
 -- Relatives often share a name: two people in the file must never become one saved relative.
 SELECT string_agg(COALESCE(NULLIF(btrim(x->>'full_name'),''),x->>'ref'),' and ') INTO kind
  FROM jsonb_array_elements(p_persons) x GROUP BY ids->>(x->>'ref') HAVING count(*)>1 LIMIT 1;
 IF kind IS NOT NULL THEN RAISE EXCEPTION '% are linked to the same relative in your tree. Link only the one who is that person.',kind USING ERRCODE='23514'; END IF;
 -- Partnerships first: each parent link can then refer to its parents' own union.
 FOR rel IN SELECT value FROM jsonb_array_elements(p_relationships) WHERE value->>'relationship_type'='spouse' LOOP
  a:=(ids->>(rel->>'from'))::uuid; b:=(ids->>(rel->>'to'))::uuid;
  IF a IS NULL OR b IS NULL OR a=b THEN RAISE EXCEPTION 'A partnership must link two different imported people.' USING ERRCODE='23514'; END IF;
  group_key:=(rel->>'union_group_id')::uuid;
  IF group_key IS NULL THEN RAISE EXCEPTION 'Every partnership needs a union group.' USING ERRCODE='22023'; END IF;
  SELECT id INTO u FROM public.unions WHERE family_id=p_family_id AND import_uid=group_key;
  -- A couple already joined here keeps that partnership, unless the years show another marriage.
  IF u IS NULL THEN
   SELECT un.id INTO u FROM public.unions un
   WHERE un.family_id=p_family_id
    AND EXISTS(SELECT 1 FROM public.union_partners WHERE family_id=p_family_id AND union_id=un.id AND person_id=a)
    AND EXISTS(SELECT 1 FROM public.union_partners WHERE family_id=p_family_id AND union_id=un.id AND person_id=b)
    AND (un.start_year IS NULL OR rel->>'start_year' IS NULL OR un.start_year=(rel->>'start_year')::integer)
    AND NOT EXISTS(SELECT 1 FROM jsonb_each_text(couples) g WHERE g.value=un.id::text)
    AND NOT EXISTS(SELECT 1 FROM jsonb_array_elements(p_relationships) x WHERE x->>'union_group_id'=un.import_uid::text)
   ORDER BY un.union_order, un.created_at, un.id LIMIT 1;
  END IF;
  IF (rel->>'start_year')::integer NOT BETWEEN 1 AND 9999 OR (rel->>'end_year')::integer NOT BETWEEN 1 AND 9999 OR (rel->>'end_year')::integer < (rel->>'start_year')::integer THEN RAISE EXCEPTION 'Partnership years must be valid and ordered.' USING ERRCODE='23514'; END IF;
  IF u IS NULL THEN
   INSERT INTO public.unions(family_id,import_uid,union_type_code,status_code,start_year,end_year,location,certainty_code,notes)
   VALUES(p_family_id,group_key,CASE WHEN rel->>'relationship_subtype'='unmarried_partner' THEN 'unmarried_partner' ELSE NULLIF(rel->>'union_type_code','') END,COALESCE(NULLIF(rel->>'status_code',''),CASE WHEN rel->>'relationship_subtype'='former_spouse' THEN 'former' ELSE 'current' END),
    (rel->>'start_year')::smallint,(rel->>'end_year')::smallint,COALESCE(rel->>'location',''),COALESCE(rel->>'certainty','confirmed'),COALESCE(rel->>'notes','')) RETURNING id INTO u;
   INSERT INTO public.union_partners(family_id,union_id,person_id) VALUES(p_family_id,u,a),(p_family_id,u,b);
   unions_added:=unions_added+1;
  ELSIF NOT EXISTS(SELECT 1 FROM public.union_partners WHERE family_id=p_family_id AND union_id=u AND person_id=a)
    OR NOT EXISTS(SELECT 1 FROM public.union_partners WHERE family_id=p_family_id AND union_id=u AND person_id=b) THEN
   RAISE EXCEPTION 'This union identifier belongs to a different partnership.' USING ERRCODE='23514';
  END IF;
  couples:=couples || jsonb_build_object(group_key::text,u);
 END LOOP;
 FOR rel IN SELECT value FROM jsonb_array_elements(p_relationships) LOOP
  kind:=rel->>'relationship_type';
  IF kind IS NULL OR kind NOT IN ('parent','spouse') THEN RAISE EXCEPTION 'Unsupported import connection type.' USING ERRCODE='22023'; END IF;
  IF kind='spouse' THEN CONTINUE; END IF;
  a:=(ids->>(rel->>'from'))::uuid; b:=(ids->>(rel->>'to'))::uuid;
  IF a IS NULL OR b IS NULL OR a=b THEN RAISE EXCEPTION 'A parent link must connect two different imported people.' USING ERRCODE='23514'; END IF;
  group_key:=(rel->>'union_group_id')::uuid; u:=NULL;
  IF group_key IS NOT NULL THEN
   SELECT un.id INTO u FROM public.unions un JOIN public.union_partners up ON up.union_id=un.id AND up.family_id=un.family_id WHERE un.family_id=p_family_id AND (un.id=(couples->>group_key::text)::uuid OR (NOT couples ? group_key::text AND un.import_uid=group_key)) AND up.person_id=a;
   IF u IS NULL THEN RAISE EXCEPTION 'A parent link refers to an unknown partnership.' USING ERRCODE='23514'; END IF;
  END IF;
  IF EXISTS(SELECT 1 FROM public.parent_child_links WHERE family_id=p_family_id AND parent_person_id=a AND child_person_id=b) THEN
   -- Saved wording stays; only a link that named no partnership is joined to the parents' own.
   UPDATE public.parent_child_links SET union_id=u WHERE family_id=p_family_id AND parent_person_id=a AND child_person_id=b AND union_id IS NULL AND u IS NOT NULL;
   CONTINUE;
  END IF;
  INSERT INTO public.parent_child_links(family_id,parent_person_id,child_person_id,union_id,parentage_type_code,certainty_code,source_notes)
  VALUES(p_family_id,a,b,u,COALESCE(rel->>'relationship_subtype','biological'),COALESCE(rel->>'certainty','confirmed'),COALESCE(rel->>'notes',''));
  links_added:=links_added+1;
 END LOOP;
 INSERT INTO public.audit_logs(family_id,actor_user_id,table_name,record_id,action,summary)
 VALUES(p_family_id,actor,'persons',p_family_id,'insert','Imported family tree: '||added||' new people, '||skipped||' reused people, '||links_added||' parent links and '||unions_added||' partnerships');
 RETURN jsonb_build_object('added',added,'reused',skipped,'parent_links',links_added,'unions',unions_added);
END;
$function$;

CREATE OR REPLACE FUNCTION public.merge_duplicate_person(p_family_id uuid, p_keep_person_id uuid, p_remove_person_id uuid, p_merged_fields jsonb DEFAULT '{}'::jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE kept public.persons; removed public.persons; chosen public.persons; link record; existing public.parent_child_links; portrait text; portrait_media_id uuid; new_parent uuid; new_child uuid; u record; target_union uuid; culture_notes text;
BEGIN
 IF auth.uid() IS NULL OR NOT public.has_family_access(p_family_id,'owner') THEN
  RAISE EXCEPTION 'Only a family Owner can merge relatives.' USING ERRCODE='42501';
 END IF;
 PERFORM 1 FROM public.families WHERE id=p_family_id AND deletion_started_at IS NULL FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'This family is unavailable.' USING ERRCODE='42501'; END IF;
 -- Recheck access after the family lock, and lock both people in stable order.
 IF NOT public.has_family_access(p_family_id,'owner') THEN RAISE EXCEPTION 'Only a family Owner can merge relatives.' USING ERRCODE='42501'; END IF;
 IF p_keep_person_id=p_remove_person_id THEN RAISE EXCEPTION 'Choose two different relatives.' USING ERRCODE='22023'; END IF;
 PERFORM id FROM public.persons WHERE family_id=p_family_id AND id IN (p_keep_person_id,p_remove_person_id) ORDER BY id FOR UPDATE;
 SELECT * INTO kept FROM public.persons WHERE id=p_keep_person_id AND family_id=p_family_id;
 SELECT * INTO removed FROM public.persons WHERE id=p_remove_person_id AND family_id=p_family_id;
 IF kept.id IS NULL OR removed.id IS NULL THEN RAISE EXCEPTION 'Both relatives must belong to this family.' USING ERRCODE='22023'; END IF;
 IF p_merged_fields IS NULL OR jsonb_typeof(p_merged_fields)<>'object' THEN RAISE EXCEPTION 'Choose the details to keep.' USING ERRCODE='22023'; END IF;
 IF EXISTS (SELECT 1 FROM jsonb_object_keys(p_merged_fields) k WHERE k NOT IN ('full_name','surname','maiden_surname','married_surname','gender','biography','praise_name','is_living','minor_override','country_code','birth_year','birth_month','birth_day','birth_precision_code','death_year','death_month','death_day','death_precision_code','birth_place','resting_place','avatar_storage_path','gedcom_uid','phone_number')) THEN
  RAISE EXCEPTION 'Some selected fields cannot be changed by a merge.' USING ERRCODE='22023';
 END IF;
 -- Reject any ancestral path between the records, even a direct parent link.
 IF EXISTS (
  WITH RECURSIVE descendants(root,id) AS (
   SELECT parent_person_id,child_person_id FROM public.parent_child_links WHERE family_id=p_family_id AND parent_person_id IN (p_keep_person_id,p_remove_person_id)
   UNION
   SELECT d.root,l.child_person_id FROM descendants d JOIN public.parent_child_links l ON l.parent_person_id=d.id WHERE l.family_id=p_family_id
  ) SELECT 1 FROM descendants WHERE (root=p_keep_person_id AND id=p_remove_person_id) OR (root=p_remove_person_id AND id=p_keep_person_id)
 ) THEN RAISE EXCEPTION 'Cannot merge % and %: one is an ancestor of the other. Check that these are the same person.', kept.full_name,removed.full_name USING ERRCODE='23514'; END IF;
 IF EXISTS(SELECT 1 FROM public.union_partners a JOIN public.union_partners b USING(union_id) WHERE a.person_id=p_keep_person_id AND b.person_id=p_remove_person_id AND a.family_id=p_family_id) THEN
  RAISE EXCEPTION 'These relatives are partners of each other. Resolve that connection before merging.' USING ERRCODE='23514';
 END IF;
 chosen := jsonb_populate_record(kept,p_merged_fields);
 IF btrim(chosen.full_name)='' THEN RAISE EXCEPTION 'The kept relative needs a name.' USING ERRCODE='22023'; END IF;
 IF chosen.avatar_storage_path IS NOT NULL AND chosen.avatar_storage_path IS DISTINCT FROM kept.avatar_storage_path AND chosen.avatar_storage_path IS DISTINCT FROM removed.avatar_storage_path THEN RAISE EXCEPTION 'Choose a portrait from these two relatives.' USING ERRCODE='22023'; END IF;
 IF chosen.gedcom_uid IS NOT NULL AND chosen.gedcom_uid IS DISTINCT FROM kept.gedcom_uid AND chosen.gedcom_uid IS DISTINCT FROM removed.gedcom_uid THEN RAISE EXCEPTION 'Choose an import identifier from these two relatives.' USING ERRCODE='22023'; END IF;
 -- Keep every portrait as a tagged photo as well as the selected profile portrait.
 FOREACH portrait IN ARRAY ARRAY[kept.avatar_storage_path,removed.avatar_storage_path] LOOP
  IF portrait IS NOT NULL THEN
   SELECT id INTO portrait_media_id FROM public.media WHERE family_id=p_family_id AND web_storage_path=portrait ORDER BY id LIMIT 1;
   IF portrait_media_id IS NULL THEN
    INSERT INTO public.media(family_id,media_type,web_storage_path,caption,mime_type,uploaded_by)
    VALUES(p_family_id,'photo',portrait,'Portrait preserved during duplicate merge',CASE WHEN lower(portrait) LIKE '%.png' THEN 'image/png' WHEN lower(portrait) LIKE '%.webp' THEN 'image/webp' ELSE 'image/jpeg' END,auth.uid()) RETURNING id INTO portrait_media_id;
   END IF;
   INSERT INTO public.media_person_tags(family_id,media_id,person_id) VALUES(p_family_id,portrait_media_id,p_keep_person_id) ON CONFLICT DO NOTHING;
  END IF;
 END LOOP;
 -- Add the replacement partner before moving parent links (composite foreign key).
 INSERT INTO public.union_partners(family_id,union_id,person_id)
 SELECT family_id,union_id,p_keep_person_id FROM public.union_partners WHERE family_id=p_family_id AND person_id=p_remove_person_id ON CONFLICT DO NOTHING;
 -- Collapse only partnerships with identical recorded facts and partners; distinct marriages remain separate.
 FOR u IN SELECT x.* FROM public.unions x JOIN public.union_partners up ON up.union_id=x.id WHERE up.person_id=p_remove_person_id AND up.family_id=p_family_id ORDER BY x.id LOOP
  SELECT t.id INTO target_union FROM public.unions t WHERE t.family_id=p_family_id AND t.id<>u.id
   AND t.union_type_code IS NOT DISTINCT FROM u.union_type_code AND t.status_code=u.status_code
   AND t.start_year IS NOT DISTINCT FROM u.start_year AND t.end_year IS NOT DISTINCT FROM u.end_year
   AND t.location=u.location AND t.certainty_code=u.certainty_code
   AND EXISTS(SELECT 1 FROM public.union_partners WHERE union_id=t.id AND person_id=p_keep_person_id)
   AND NOT EXISTS(SELECT 1 FROM public.union_partners WHERE union_id=t.id AND person_id=p_remove_person_id)
   AND ARRAY(SELECT person_id FROM public.union_partners WHERE union_id=t.id ORDER BY person_id)=ARRAY(SELECT person_id FROM public.union_partners WHERE union_id=u.id AND person_id<>p_remove_person_id ORDER BY person_id)
   ORDER BY t.id LIMIT 1;
  IF target_union IS NOT NULL THEN
   INSERT INTO public.union_partners(family_id,union_id,person_id) VALUES(p_family_id,target_union,p_remove_person_id) ON CONFLICT DO NOTHING;
   UPDATE public.parent_child_links SET union_id=target_union WHERE family_id=p_family_id AND union_id=u.id;
   UPDATE public.unions SET notes=concat_ws(E'\n\n',NULLIF(notes,''),CASE WHEN notes<>u.notes THEN NULLIF(u.notes,'') END) WHERE id=target_union;
   DELETE FROM public.unions WHERE family_id=p_family_id AND id=u.id;
  END IF;
 END LOOP;
 FOR link IN SELECT * FROM public.parent_child_links WHERE family_id=p_family_id AND (parent_person_id=p_remove_person_id OR child_person_id=p_remove_person_id) ORDER BY id LOOP
  new_parent:=CASE WHEN link.parent_person_id=p_remove_person_id THEN p_keep_person_id ELSE link.parent_person_id END;
  new_child:=CASE WHEN link.child_person_id=p_remove_person_id THEN p_keep_person_id ELSE link.child_person_id END;
  SELECT * INTO existing FROM public.parent_child_links WHERE family_id=p_family_id AND parent_person_id=new_parent AND child_person_id=new_child;
  IF existing.id IS NOT NULL THEN
   -- Conflicting parentage evidence must be resolved, not silently overwritten.
   IF existing.parentage_type_code<>link.parentage_type_code OR (existing.union_id IS NOT NULL AND link.union_id IS NOT NULL AND existing.union_id<>link.union_id) THEN
    RAISE EXCEPTION 'These relatives have conflicting parentage or partnership links. Resolve those connections before merging.' USING ERRCODE='23514';
   END IF;
   UPDATE public.parent_child_links SET source_notes=concat_ws(E'\n\n',NULLIF(existing.source_notes,''),CASE WHEN link.source_notes<>existing.source_notes THEN NULLIF(link.source_notes,'') END),union_id=COALESCE(existing.union_id,link.union_id) WHERE id=existing.id;
   DELETE FROM public.parent_child_links WHERE id=link.id;
  ELSE
   UPDATE public.parent_child_links SET parent_person_id=new_parent,child_person_id=new_child WHERE id=link.id;
  END IF;
 END LOOP;
 DELETE FROM public.union_partners WHERE family_id=p_family_id AND person_id=p_remove_person_id;
 INSERT INTO public.media_person_tags(family_id,media_id,person_id) SELECT family_id,media_id,p_keep_person_id FROM public.media_person_tags WHERE family_id=p_family_id AND person_id=p_remove_person_id ON CONFLICT DO NOTHING;
 DELETE FROM public.media_person_tags WHERE family_id=p_family_id AND person_id=p_remove_person_id;
 INSERT INTO public.oral_history_persons(family_id,oral_history_id,person_id) SELECT family_id,oral_history_id,p_keep_person_id FROM public.oral_history_persons WHERE family_id=p_family_id AND person_id=p_remove_person_id ON CONFLICT DO NOTHING;
 DELETE FROM public.oral_history_persons WHERE family_id=p_family_id AND person_id=p_remove_person_id;
 INSERT INTO public.timeline_event_persons(family_id,timeline_event_id,person_id) SELECT family_id,timeline_event_id,p_keep_person_id FROM public.timeline_event_persons WHERE family_id=p_family_id AND person_id=p_remove_person_id ON CONFLICT DO NOTHING;
 DELETE FROM public.timeline_event_persons WHERE family_id=p_family_id AND person_id=p_remove_person_id;
 INSERT INTO public.person_clan_affiliations(family_id,person_id,clan_profile_id,affiliation_type_code) SELECT family_id,p_keep_person_id,clan_profile_id,affiliation_type_code FROM public.person_clan_affiliations WHERE family_id=p_family_id AND person_id=p_remove_person_id ON CONFLICT DO NOTHING;
 -- Preserve a differing language on a same-labelled cultural identity in the biography.
 SELECT string_agg('Cultural identity: '||a.affiliation_label||' (language: '||COALESCE(a.language_code,'not recorded')||')',E'\n') INTO culture_notes
 FROM public.person_cultural_affiliations a JOIN public.person_cultural_affiliations b ON b.person_id=p_keep_person_id AND b.affiliation_label=a.affiliation_label WHERE a.person_id=p_remove_person_id AND a.family_id=p_family_id AND a.language_code IS DISTINCT FROM b.language_code;
 chosen.biography:=concat_ws(E'\n\n',NULLIF(chosen.biography,''),culture_notes);
 INSERT INTO public.person_cultural_affiliations(family_id,person_id,affiliation_label,language_code) SELECT family_id,p_keep_person_id,affiliation_label,language_code FROM public.person_cultural_affiliations WHERE family_id=p_family_id AND person_id=p_remove_person_id ON CONFLICT DO NOTHING;
 UPDATE public.oral_histories SET storyteller_person_id=p_keep_person_id WHERE family_id=p_family_id AND storyteller_person_id=p_remove_person_id;
 UPDATE public.praise_poetry SET reciter_person_id=p_keep_person_id WHERE family_id=p_family_id AND reciter_person_id=p_remove_person_id;
 -- Free the removed identifier before selecting it for the kept row.
 UPDATE public.persons SET gedcom_uid=NULL WHERE id=p_remove_person_id AND family_id=p_family_id;
 UPDATE public.persons SET full_name=chosen.full_name,surname=chosen.surname,maiden_surname=chosen.maiden_surname,married_surname=chosen.married_surname,gender=chosen.gender,biography=chosen.biography,praise_name=chosen.praise_name,is_living=chosen.is_living,minor_override=chosen.minor_override,country_code=chosen.country_code,birth_year=chosen.birth_year,birth_month=chosen.birth_month,birth_day=chosen.birth_day,birth_precision_code=chosen.birth_precision_code,death_year=chosen.death_year,death_month=chosen.death_month,death_day=chosen.death_day,death_precision_code=chosen.death_precision_code,birth_place=chosen.birth_place,resting_place=chosen.resting_place,avatar_storage_path=chosen.avatar_storage_path,gedcom_uid=chosen.gedcom_uid,phone_number=chosen.phone_number WHERE id=p_keep_person_id AND family_id=p_family_id;
 -- Whose account this is follows the person who is kept, unless that person is already someone's account.
 IF NOT EXISTS (SELECT 1 FROM public.family_roles WHERE family_id=p_family_id AND person_id=p_keep_person_id) THEN
  UPDATE public.family_invites SET person_id=p_keep_person_id WHERE family_id=p_family_id AND person_id=p_remove_person_id;
  UPDATE public.family_roles SET person_id=p_keep_person_id WHERE family_id=p_family_id AND person_id=p_remove_person_id;
 END IF;
 UPDATE public.family_gatherings SET host_person_id=p_keep_person_id WHERE family_id=p_family_id AND host_person_id=p_remove_person_id;
 UPDATE public.gathering_rsvps SET person_id=p_keep_person_id WHERE family_id=p_family_id AND person_id=p_remove_person_id;
 UPDATE public.gathering_contributions SET contributor_person_id=p_keep_person_id WHERE family_id=p_family_id AND contributor_person_id=p_remove_person_id;
 DELETE FROM public.persons WHERE id=p_remove_person_id AND family_id=p_family_id;
 INSERT INTO public.audit_logs(family_id,actor_user_id,table_name,record_id,action,summary) VALUES(p_family_id,auth.uid(),'persons',p_keep_person_id,'update','Merged two duplicate relatives; preserved family connections and memories');
 RETURN p_keep_person_id;
END;
$function$;
