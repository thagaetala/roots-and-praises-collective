CREATE OR REPLACE FUNCTION public.import_family_tree(p_family_id uuid, p_persons jsonb, p_relationships jsonb, p_replace_existing boolean DEFAULT false)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $function$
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
    birth_year,birth_month,birth_day,birth_precision_code,death_year,death_month,death_day,death_precision_code)
   VALUES(p_family_id,uid,btrim(item->>'full_name'),COALESCE(item->>'surname',''),COALESCE(item->>'maiden_surname',''),COALESCE(item->>'married_surname',''),COALESCE(item->>'gender','unspecified'),COALESCE(item->>'biography',''),COALESCE(item->>'birth_place',''),COALESCE(item->>'resting_place',''),COALESCE((item->>'is_living')::boolean,true),
    (item->>'birth_year')::smallint,(item->>'birth_month')::smallint,(item->>'birth_day')::smallint,COALESCE(item->>'birth_precision_code','unknown'),
    (item->>'death_year')::smallint,(item->>'death_month')::smallint,(item->>'death_day')::smallint,COALESCE(item->>'death_precision_code','unknown')) RETURNING id INTO saved;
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
REVOKE ALL ON FUNCTION public.import_family_tree(uuid,jsonb,jsonb,boolean) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.import_family_tree(uuid,jsonb,jsonb,boolean) TO authenticated,service_role;

CREATE OR REPLACE FUNCTION public.prevent_ancestry_loop()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $function$
DECLARE parent_name text; child_name text;
BEGIN
  IF TG_OP = 'UPDATE'
     AND NEW.parent_person_id = OLD.parent_person_id
     AND NEW.child_person_id = OLD.child_person_id THEN
    RETURN NEW;
  END IF;
  -- One change to a family's ancestry at a time, so two opposite links cannot both slip in.
  PERFORM 1 FROM public.families WHERE id = NEW.family_id FOR UPDATE;
  IF EXISTS (
    WITH RECURSIVE descendants(id) AS (
      SELECT NEW.child_person_id
      UNION
      SELECT link.child_person_id
        FROM public.parent_child_links AS link
        JOIN descendants ON link.parent_person_id = descendants.id
       WHERE link.family_id = NEW.family_id AND link.id <> NEW.id
    )
    SELECT 1 FROM descendants WHERE id = NEW.parent_person_id
  ) THEN
    -- This runs before row-level security, so names are only for people who may see the family.
    IF NEW.parent_person_id <> NEW.child_person_id AND public.has_family_access(NEW.family_id, 'viewer') THEN
      SELECT full_name INTO parent_name FROM public.persons WHERE id = NEW.parent_person_id AND family_id = NEW.family_id;
      SELECT full_name INTO child_name FROM public.persons WHERE id = NEW.child_person_id AND family_id = NEW.family_id;
    END IF;
    IF parent_name IS NOT NULL AND child_name IS NOT NULL THEN
      RAISE EXCEPTION 'This connection would create circular ancestry: % is already an ancestor of %, so % cannot also be their parent. A person cannot be their own ancestor.', child_name, parent_name, parent_name USING ERRCODE = '23514';
    END IF;
    RAISE EXCEPTION 'This connection would create circular ancestry. A person cannot be their own ancestor.' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$function$;
