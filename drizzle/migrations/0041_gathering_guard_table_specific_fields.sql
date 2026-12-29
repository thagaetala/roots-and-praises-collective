CREATE OR REPLACE FUNCTION public.guard_gathering_record() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
BEGIN
 IF TG_OP='UPDATE' THEN
  IF NEW.id IS DISTINCT FROM OLD.id THEN RAISE EXCEPTION 'A record id cannot be changed' USING ERRCODE='42501'; END IF;
  IF NEW.family_id IS DISTINCT FROM OLD.family_id THEN RAISE EXCEPTION 'A record cannot be moved to another family' USING ERRCODE='42501'; END IF;
  IF TG_TABLE_NAME IN ('gathering_rsvps','gathering_contributions') THEN
   IF NEW.gathering_id IS DISTINCT FROM OLD.gathering_id THEN RAISE EXCEPTION 'A record cannot be moved to another gathering' USING ERRCODE='42501'; END IF;
  END IF;
  IF current_user IN ('anon','authenticated') THEN
   IF TG_TABLE_NAME='gathering_rsvps' THEN
    IF NEW.user_id IS DISTINCT FROM OLD.user_id THEN RAISE EXCEPTION 'RSVP account attribution cannot be changed' USING ERRCODE='42501'; END IF;
   ELSIF TG_TABLE_NAME='gathering_contributions' THEN
    IF NEW.contributor_user_id IS DISTINCT FROM OLD.contributor_user_id THEN RAISE EXCEPTION 'Contributor account attribution cannot be changed' USING ERRCODE='42501'; END IF;
   END IF;
  END IF;
 END IF;
 RETURN NEW;
END $$;
CREATE INDEX family_gatherings_family_album ON public.family_gatherings(family_id,album_id);
CREATE INDEX family_gatherings_family_host_person ON public.family_gatherings(family_id,host_person_id);
CREATE INDEX family_gatherings_family_host_user ON public.family_gatherings(family_id,host_user_id);
CREATE INDEX gathering_rsvps_family_person ON public.gathering_rsvps(family_id,person_id);
CREATE INDEX gathering_contributions_family_person ON public.gathering_contributions(family_id,contributor_person_id);