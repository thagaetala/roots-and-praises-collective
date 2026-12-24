-- Rollback (no data is touched by this migration):
--   DROP TRIGGER lock_record_family ON public.<each of the nine tables below>;
--   DROP FUNCTION public.lock_record_family_and_attribution();
--   DROP POLICY "Owners update families" ON public.families;
--   CREATE POLICY "Owners and editors update families" ON public.families
--     FOR UPDATE TO authenticated
--     USING (public.has_family_access(id, 'editor'))
--     WITH CHECK (public.has_family_access(id, 'editor'));

-- Row-level security checks the old and new family separately, so someone who
-- edits two families could move a record between them. Only a trigger can
-- compare the old row with the new one.
-- The trigger argument names the table's attribution column, if it has one.
CREATE FUNCTION public.lock_record_family_and_attribution()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NEW.family_id IS DISTINCT FROM OLD.family_id THEN
    RAISE EXCEPTION 'A record cannot be moved to another family' USING ERRCODE = '42501';
  END IF;
  IF TG_ARGV[0] = 'created_by' THEN
    NEW.created_by := OLD.created_by;
  ELSIF TG_ARGV[0] = 'contributor_id' THEN
    NEW.contributor_id := OLD.contributor_id;
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.lock_record_family_and_attribution() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER lock_record_family BEFORE UPDATE ON public.persons
  FOR EACH ROW EXECUTE FUNCTION public.lock_record_family_and_attribution();
CREATE TRIGGER lock_record_family BEFORE UPDATE ON public.relationships
  FOR EACH ROW EXECUTE FUNCTION public.lock_record_family_and_attribution();
CREATE TRIGGER lock_record_family BEFORE UPDATE ON public.clan_profiles
  FOR EACH ROW EXECUTE FUNCTION public.lock_record_family_and_attribution();
CREATE TRIGGER lock_record_family BEFORE UPDATE ON public.praise_poetry
  FOR EACH ROW EXECUTE FUNCTION public.lock_record_family_and_attribution('created_by');
CREATE TRIGGER lock_record_family BEFORE UPDATE ON public.albums
  FOR EACH ROW EXECUTE FUNCTION public.lock_record_family_and_attribution('created_by');
CREATE TRIGGER lock_record_family BEFORE UPDATE ON public.timeline_events
  FOR EACH ROW EXECUTE FUNCTION public.lock_record_family_and_attribution('created_by');
CREATE TRIGGER lock_record_family BEFORE UPDATE ON public.family_stories
  FOR EACH ROW EXECUTE FUNCTION public.lock_record_family_and_attribution('created_by');
CREATE TRIGGER lock_record_family BEFORE UPDATE ON public.media
  FOR EACH ROW EXECUTE FUNCTION public.lock_record_family_and_attribution('contributor_id');
CREATE TRIGGER lock_record_family BEFORE UPDATE ON public.oral_histories
  FOR EACH ROW EXECUTE FUNCTION public.lock_record_family_and_attribution('contributor_id');

DROP POLICY "Owners and editors update families" ON public.families;
CREATE POLICY "Owners update families" ON public.families
  FOR UPDATE TO authenticated
  USING (public.has_family_access(id, 'owner'))
  WITH CHECK (public.has_family_access(id, 'owner'));