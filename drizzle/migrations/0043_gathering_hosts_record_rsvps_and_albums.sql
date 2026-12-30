ALTER POLICY rsvp_add ON public.gathering_rsvps WITH CHECK (
 family_id IN (SELECT public.accessible_family_ids('viewer')) AND (
  user_id=(SELECT auth.uid())
  OR family_id IN (SELECT public.accessible_family_ids('editor'))
  OR (user_id IS NULL AND EXISTS (SELECT 1 FROM public.family_gatherings g WHERE g.id=gathering_rsvps.gathering_id AND g.family_id=gathering_rsvps.family_id AND g.host_user_id=(SELECT auth.uid())))
 ));
ALTER POLICY rsvp_edit ON public.gathering_rsvps USING (
 family_id IN (SELECT public.accessible_family_ids('viewer')) AND (
  user_id=(SELECT auth.uid())
  OR family_id IN (SELECT public.accessible_family_ids('editor'))
  OR (user_id IS NULL AND EXISTS (SELECT 1 FROM public.family_gatherings g WHERE g.id=gathering_rsvps.gathering_id AND g.family_id=gathering_rsvps.family_id AND g.host_user_id=(SELECT auth.uid())))
 )) WITH CHECK (
 family_id IN (SELECT public.accessible_family_ids('viewer')) AND (
  user_id=(SELECT auth.uid())
  OR family_id IN (SELECT public.accessible_family_ids('editor'))
  OR (user_id IS NULL AND EXISTS (SELECT 1 FROM public.family_gatherings g WHERE g.id=gathering_rsvps.gathering_id AND g.family_id=gathering_rsvps.family_id AND g.host_user_id=(SELECT auth.uid())))
 ));

-- Saves the album and its link together, so an album is never left behind without its gathering.
CREATE FUNCTION public.create_gathering_album(p_family_id uuid, p_gathering_id uuid) RETURNS uuid
LANGUAGE plpgsql SECURITY INVOKER SET search_path=public AS $$
DECLARE gathering public.family_gatherings; new_album uuid;
BEGIN
 IF auth.uid() IS NULL OR NOT public.has_family_access(p_family_id,'editor') THEN
  RAISE EXCEPTION 'Only an Owner or Editor can create an album.' USING ERRCODE='42501';
 END IF;
 SELECT * INTO gathering FROM public.family_gatherings WHERE id=p_gathering_id AND family_id=p_family_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'This gathering is unavailable.' USING ERRCODE='22023'; END IF;
 IF gathering.album_id IS NOT NULL THEN RETURN gathering.album_id; END IF;
 INSERT INTO public.albums(family_id,created_by,title,description)
 VALUES (p_family_id,auth.uid(),gathering.title,'Shared photos from this gathering.') RETURNING id INTO new_album;
 UPDATE public.family_gatherings SET album_id=new_album WHERE id=p_gathering_id AND family_id=p_family_id;
 RETURN new_album;
END $$;
REVOKE EXECUTE ON FUNCTION public.create_gathering_album(uuid,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.create_gathering_album(uuid,uuid) TO authenticated,service_role;

-- Merging relatives also moves their place in gatherings; the rest of the merge stays exactly as it is.
DO $do$
DECLARE
 definition text := pg_get_functiondef('public.merge_duplicate_person(uuid,uuid,uuid,jsonb)'::regprocedure);
 removal text := ' DELETE FROM public.persons WHERE id=p_remove_person_id AND family_id=p_family_id;';
BEGIN
 IF (length(definition)-length(replace(definition,removal,'')))<>length(removal) THEN
  RAISE EXCEPTION 'merge_duplicate_person has changed; add the gathering links to it by hand';
 END IF;
 EXECUTE replace(definition,removal,
  ' UPDATE public.family_gatherings SET host_person_id=p_keep_person_id WHERE family_id=p_family_id AND host_person_id=p_remove_person_id;
 UPDATE public.gathering_rsvps SET person_id=p_keep_person_id WHERE family_id=p_family_id AND person_id=p_remove_person_id;
 UPDATE public.gathering_contributions SET contributor_person_id=p_keep_person_id WHERE family_id=p_family_id AND contributor_person_id=p_remove_person_id;
'||removal);
END $do$;