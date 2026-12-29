-- Whose account each person on the tree is. A key that includes the family keeps the link inside it,
-- and deleting the person only clears the link, never someone's access.
ALTER TABLE public.family_roles ADD COLUMN person_id uuid;
ALTER TABLE public.family_roles ADD CONSTRAINT family_roles_person_fkey
  FOREIGN KEY (family_id, person_id) REFERENCES public.persons (family_id, id) ON DELETE SET NULL (person_id);
CREATE UNIQUE INDEX family_roles_one_account_per_person ON public.family_roles (family_id, person_id) WHERE person_id IS NOT NULL;
ALTER TABLE public.family_invites ADD COLUMN person_id uuid;
ALTER TABLE public.family_invites ADD CONSTRAINT family_invites_person_fkey
  FOREIGN KEY (family_id, person_id) REFERENCES public.persons (family_id, id) ON DELETE SET NULL (person_id);
CREATE INDEX family_invites_person_idx ON public.family_invites (family_id, person_id);

CREATE FUNCTION public.set_my_family_person(p_family_id uuid, p_person_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $function$
BEGIN
  IF (SELECT auth.uid()) IS NULL OR NOT public.has_family_access(p_family_id, 'viewer') THEN
    RAISE EXCEPTION 'Only people in this family can say who they are on its tree.' USING ERRCODE = '42501';
  END IF;
  IF p_person_id IS NOT NULL THEN
    IF NOT EXISTS (SELECT 1 FROM public.persons WHERE id = p_person_id AND family_id = p_family_id) THEN
      RAISE EXCEPTION 'This person is not on this family''s tree.' USING ERRCODE = '22023';
    END IF;
    IF EXISTS (SELECT 1 FROM public.family_roles
                WHERE family_id = p_family_id AND person_id = p_person_id AND user_id <> (SELECT auth.uid())) THEN
      RAISE EXCEPTION 'This person is already linked to another collaborator''s account.' USING ERRCODE = '23505';
    END IF;
  END IF;
  UPDATE public.family_roles SET person_id = p_person_id
   WHERE family_id = p_family_id AND user_id = (SELECT auth.uid()) AND person_id IS DISTINCT FROM p_person_id;
EXCEPTION WHEN unique_violation THEN
  -- Also reached when two relatives choose the same person at the same moment.
  RAISE EXCEPTION 'This person is already linked to another collaborator''s account.' USING ERRCODE = '23505';
END;
$function$;
REVOKE ALL ON FUNCTION public.set_my_family_person(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_my_family_person(uuid, uuid) TO authenticated, service_role;

-- A new family's creator is the first person on its tree.
CREATE OR REPLACE FUNCTION public.create_family_space(p_surname text, p_motto text, p_description text, p_self_name text, p_birth_date date DEFAULT NULL::date, p_home_village text DEFAULT ''::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  current_user_id uuid := auth.uid();
  new_family_id uuid;
  new_person_id uuid;
BEGIN
  IF current_user_id IS NULL THEN
    RAISE EXCEPTION 'A signed-in account is required to create a family' USING ERRCODE = '42501';
  END IF;
  IF btrim(COALESCE(p_surname, '')) = '' OR btrim(COALESCE(p_self_name, '')) = '' THEN
    RAISE EXCEPTION 'A family name and your own name are required' USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.families (created_by, surname, motto, description)
  VALUES (
    current_user_id,
    btrim(p_surname),
    btrim(COALESCE(p_motto, '')),
    btrim(COALESCE(p_description, ''))
  )
  RETURNING id INTO new_family_id;

  INSERT INTO public.persons (family_id, full_name, surname, birth_date, home_village)
  VALUES (
    new_family_id,
    btrim(p_self_name),
    btrim(p_surname),
    p_birth_date,
    btrim(COALESCE(p_home_village, ''))
  )
  RETURNING id INTO new_person_id;

  INSERT INTO public.family_roles (family_id, user_id, role, person_id)
  VALUES (new_family_id, current_user_id, 'owner', new_person_id);

  RETURN new_family_id;
END;
$function$;

CREATE OR REPLACE FUNCTION public.create_family_space(p_surname text, p_self_name text, p_motto text DEFAULT ''::text, p_description text DEFAULT ''::text, p_country_code text DEFAULT 'ZA'::text, p_birth_date date DEFAULT NULL::date, p_birth_place text DEFAULT ''::text, p_birth_year smallint DEFAULT NULL::smallint, p_birth_month smallint DEFAULT NULL::smallint, p_birth_day smallint DEFAULT NULL::smallint, p_birth_precision text DEFAULT 'unknown'::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  current_user_id uuid := auth.uid();
  new_family_id uuid;
  new_person_id uuid;
BEGIN
  IF current_user_id IS NULL THEN
    RAISE EXCEPTION 'A signed-in account is required to create a family' USING ERRCODE = '42501';
  END IF;
  IF btrim(COALESCE(p_surname, '')) = '' OR btrim(COALESCE(p_self_name, '')) = '' THEN
    RAISE EXCEPTION 'A family name and your own name are required' USING ERRCODE = '22023';
  END IF;
  IF p_birth_year IS NULL THEN
    p_birth_year := extract(year FROM p_birth_date);
    p_birth_month := extract(month FROM p_birth_date);
    p_birth_day := extract(day FROM p_birth_date);
  END IF;

  PERFORM public.ensure_own_profile();
  INSERT INTO public.families (created_by, surname, motto, description, country_code)
  VALUES (current_user_id, btrim(p_surname), btrim(COALESCE(p_motto, '')), btrim(COALESCE(p_description, '')), COALESCE(p_country_code, 'ZA'))
  RETURNING id INTO new_family_id;

  INSERT INTO public.persons (family_id, full_name, surname, birth_year, birth_month, birth_day, birth_precision_code, birth_place)
  VALUES (new_family_id, btrim(p_self_name), btrim(p_surname),
    p_birth_year, p_birth_month, p_birth_day, COALESCE(p_birth_precision, 'unknown'), btrim(COALESCE(p_birth_place, '')))
  RETURNING id INTO new_person_id;

  INSERT INTO public.family_roles (family_id, user_id, role, person_id)
  VALUES (new_family_id, current_user_id, 'owner', new_person_id);

  RETURN new_family_id;
END;
$function$;

-- An invitation can say who the relative is on the tree.
CREATE OR REPLACE FUNCTION public.accept_family_invite(invite_token uuid)
 RETURNS TABLE(family_id uuid, role text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
#variable_conflict use_column
DECLARE
  current_family_id uuid;
  invited_role text;
  required_email text;
  sender_id uuid;
  invited_person_id uuid;
  current_user_id uuid := auth.uid();
  current_email text := lower(COALESCE(auth.jwt() ->> 'email', ''));
BEGIN
  IF current_user_id IS NULL THEN
    RAISE EXCEPTION 'A signed-in account is required to accept an invitation';
  END IF;

  SELECT fi.family_id, fi.role, lower(COALESCE(fi.invited_email, '')), fi.created_by, fi.person_id
    INTO current_family_id, invited_role, required_email, sender_id, invited_person_id
    FROM public.family_invites AS fi
   WHERE fi.token = invite_token
     AND fi.accepted_at IS NULL
     AND fi.expires_at > now()
   FOR UPDATE;

  IF current_family_id IS NULL THEN
    RAISE EXCEPTION 'This invitation is invalid, expired, or already used';
  END IF;
  -- Locked, so an ownership change at the same moment is either seen here or waits for this to finish.
  PERFORM 1
     FROM public.family_roles AS sender
     JOIN public.profiles AS account ON account.id = sender.user_id
    WHERE sender.family_id = current_family_id
      AND sender.user_id = sender_id
      AND sender.role = 'owner'
      AND account.auth_user_id IS NOT NULL
      FOR SHARE OF sender;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'This invitation is no longer valid because its sender is not an Owner of this family';
  END IF;
  IF required_email <> '' AND required_email <> current_email THEN
    RAISE EXCEPTION 'This invitation was created for a different email address';
  END IF;

  PERFORM public.ensure_own_profile();
  IF EXISTS (
    SELECT 1 FROM public.family_roles AS claimed
     WHERE claimed.family_id = current_family_id AND claimed.person_id = invited_person_id
  ) THEN
    invited_person_id := NULL;
  END IF;
  BEGIN
    INSERT INTO public.family_roles AS fr (family_id, user_id, role, person_id)
    VALUES (current_family_id, current_user_id, invited_role, invited_person_id)
    ON CONFLICT ON CONSTRAINT family_roles_family_id_user_id_key DO UPDATE
       SET person_id = EXCLUDED.person_id
     WHERE fr.person_id IS NULL AND EXCLUDED.person_id IS NOT NULL;
  EXCEPTION WHEN unique_violation OR foreign_key_violation THEN
    -- Someone else claimed this person, or it was deleted, at this very moment: still let them join.
    INSERT INTO public.family_roles AS fr (family_id, user_id, role)
    VALUES (current_family_id, current_user_id, invited_role)
    ON CONFLICT ON CONSTRAINT family_roles_family_id_user_id_key DO NOTHING;
  END;

  UPDATE public.family_invites AS fi
     SET accepted_at = now(), accepted_by = current_user_id
   WHERE fi.token = invite_token AND fi.accepted_at IS NULL;

  RETURN QUERY SELECT current_family_id, invited_role;
END;
$function$;

CREATE OR REPLACE FUNCTION public.record_audit_log()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$ DECLARE r jsonb:=CASE WHEN TG_OP='DELETE' THEN to_jsonb(OLD) ELSE to_jsonb(NEW) END; subject text; BEGIN subject:=CASE TG_TABLE_NAME WHEN 'persons' THEN 'relative' WHEN 'family_roles' THEN 'collaborator role' ELSE 'connection' END;
 -- Saying who someone is on the tree leaves their role as it was.
 IF TG_TABLE_NAME='family_roles' AND TG_OP='UPDATE' AND to_jsonb(OLD)->>'role' IS NOT DISTINCT FROM r->>'role' THEN subject:='collaborator''s place on the tree'; END IF;
 INSERT INTO public.audit_logs(family_id,actor_user_id,table_name,record_id,action,summary) SELECT f.id,(SELECT p.id FROM public.profiles p WHERE p.id=(select auth.uid())),TG_TABLE_NAME,(r->>'id')::uuid,lower(TG_OP),CASE TG_OP WHEN 'INSERT' THEN 'Added ' WHEN 'UPDATE' THEN 'Changed ' ELSE 'Removed ' END || subject FROM public.families f WHERE f.id=(r->>'family_id')::uuid; RETURN NULL; END $function$;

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
 IF EXISTS (SELECT 1 FROM jsonb_object_keys(p_merged_fields) k WHERE k NOT IN ('full_name','surname','maiden_surname','married_surname','gender','biography','praise_name','is_living','minor_override','country_code','birth_year','birth_month','birth_day','birth_precision_code','death_year','death_month','death_day','death_precision_code','birth_place','resting_place','avatar_storage_path','gedcom_uid')) THEN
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
 UPDATE public.persons SET full_name=chosen.full_name,surname=chosen.surname,maiden_surname=chosen.maiden_surname,married_surname=chosen.married_surname,gender=chosen.gender,biography=chosen.biography,praise_name=chosen.praise_name,is_living=chosen.is_living,minor_override=chosen.minor_override,country_code=chosen.country_code,birth_year=chosen.birth_year,birth_month=chosen.birth_month,birth_day=chosen.birth_day,birth_precision_code=chosen.birth_precision_code,death_year=chosen.death_year,death_month=chosen.death_month,death_day=chosen.death_day,death_precision_code=chosen.death_precision_code,birth_place=chosen.birth_place,resting_place=chosen.resting_place,avatar_storage_path=chosen.avatar_storage_path,gedcom_uid=chosen.gedcom_uid WHERE id=p_keep_person_id AND family_id=p_family_id;
 -- Whose account this is follows the person who is kept, unless that person is already someone's account.
 IF NOT EXISTS (SELECT 1 FROM public.family_roles WHERE family_id=p_family_id AND person_id=p_keep_person_id) THEN
  UPDATE public.family_invites SET person_id=p_keep_person_id WHERE family_id=p_family_id AND person_id=p_remove_person_id;
  UPDATE public.family_roles SET person_id=p_keep_person_id WHERE family_id=p_family_id AND person_id=p_remove_person_id;
 END IF;
 DELETE FROM public.persons WHERE id=p_remove_person_id AND family_id=p_family_id;
 INSERT INTO public.audit_logs(family_id,actor_user_id,table_name,record_id,action,summary) VALUES(p_family_id,auth.uid(),'persons',p_keep_person_id,'update','Merged two duplicate relatives; preserved family connections and memories');
 RETURN p_keep_person_id;
END;
$function$;
