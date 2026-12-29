CREATE OR REPLACE FUNCTION public.guard_gathering_record() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
BEGIN
 IF TG_OP='UPDATE' THEN
  IF NEW.id IS DISTINCT FROM OLD.id THEN RAISE EXCEPTION 'A record id cannot be changed' USING ERRCODE='42501'; END IF;
  IF NEW.family_id IS DISTINCT FROM OLD.family_id THEN RAISE EXCEPTION 'A record cannot be moved to another family' USING ERRCODE='42501'; END IF;
  IF TG_TABLE_NAME IN ('gathering_rsvps','gathering_contributions') THEN
   IF NEW.gathering_id IS DISTINCT FROM OLD.gathering_id THEN RAISE EXCEPTION 'A record cannot be moved to another gathering' USING ERRCODE='42501'; END IF;
  END IF;
  IF current_user IN ('anon','authenticated') THEN
   IF TG_TABLE_NAME='family_gatherings' THEN
    NEW.created_by:=OLD.created_by;
   ELSIF TG_TABLE_NAME='gathering_rsvps' THEN
    IF NEW.user_id IS DISTINCT FROM OLD.user_id THEN RAISE EXCEPTION 'RSVP account attribution cannot be changed' USING ERRCODE='42501'; END IF;
   ELSIF TG_TABLE_NAME='gathering_contributions' THEN
    IF NEW.contributor_user_id IS DISTINCT FROM OLD.contributor_user_id THEN RAISE EXCEPTION 'Contributor account attribution cannot be changed' USING ERRCODE='42501'; END IF;
   END IF;
  END IF;
 END IF;
 RETURN NEW;
END $$;
CREATE OR REPLACE TRIGGER lock_record_family BEFORE UPDATE ON public.family_gatherings FOR EACH ROW EXECUTE FUNCTION public.lock_record_family_and_attribution('');