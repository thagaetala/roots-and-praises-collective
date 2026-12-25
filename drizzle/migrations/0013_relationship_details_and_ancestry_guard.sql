ALTER TABLE public.relationships ADD COLUMN relationship_subtype text NOT NULL DEFAULT 'biological', ADD COLUMN certainty text NOT NULL DEFAULT 'confirmed', ADD COLUMN notes text NOT NULL DEFAULT '';
ALTER TABLE public.relationships ADD CONSTRAINT relationships_subtype_valid CHECK (relationship_subtype IN ('biological','adoptive','step','foster','guardian','spouse','former_spouse','unmarried_partner')), ADD CONSTRAINT relationships_certainty_valid CHECK (certainty IN ('confirmed','oral_tradition','uncertain'));
DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='public.relationships'::regclass AND contype='c' AND pg_get_constraintdef(oid) LIKE '%person_id <> related_person_id%') THEN ALTER TABLE public.relationships ADD CONSTRAINT relationships_different_people CHECK (person_id <> related_person_id) NOT VALID; END IF; END $$;
ALTER TABLE public.relationships VALIDATE CONSTRAINT relationships_different_people;
CREATE FUNCTION public.prevent_circular_ancestry() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE parent_id uuid; child_id uuid; has_cycle boolean;
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF NEW.family_id IS DISTINCT FROM OLD.family_id THEN RAISE EXCEPTION 'A record cannot be moved to another family' USING ERRCODE='23514'; END IF;
    IF NEW.person_id = OLD.person_id AND NEW.related_person_id = OLD.related_person_id AND NEW.relationship_type = OLD.relationship_type THEN RETURN NEW; END IF;
  END IF;
  PERFORM 1 FROM public.families WHERE id=NEW.family_id FOR UPDATE;
  IF NOT EXISTS(SELECT 1 FROM public.persons WHERE id=NEW.person_id AND family_id=NEW.family_id) OR NOT EXISTS(SELECT 1 FROM public.persons WHERE id=NEW.related_person_id AND family_id=NEW.family_id) THEN
    RAISE EXCEPTION 'Choose two people from this family.' USING ERRCODE='23514';
  END IF;
  IF NEW.person_id=NEW.related_person_id THEN RAISE EXCEPTION 'Choose two different family members.' USING ERRCODE='23514'; END IF;
  IF NEW.relationship_type NOT IN ('parent','child') THEN RETURN NEW; END IF;
  parent_id := CASE WHEN NEW.relationship_type='parent' THEN NEW.person_id ELSE NEW.related_person_id END;
  child_id := CASE WHEN NEW.relationship_type='parent' THEN NEW.related_person_id ELSE NEW.person_id END;
  WITH RECURSIVE edges AS (
    SELECT CASE WHEN r.relationship_type='parent' THEN r.person_id ELSE r.related_person_id END AS p,
           CASE WHEN r.relationship_type='parent' THEN r.related_person_id ELSE r.person_id END AS c
    FROM public.relationships r WHERE r.family_id=NEW.family_id AND r.relationship_type IN ('parent','child') AND r.id<>NEW.id
  ), descendants(id) AS (
    SELECT child_id UNION SELECT e.c FROM edges e JOIN descendants d ON e.p=d.id
  ) SELECT EXISTS(SELECT 1 FROM descendants WHERE id=parent_id) INTO has_cycle;
  IF has_cycle THEN RAISE EXCEPTION 'This connection would create circular ancestry. A person cannot be their own ancestor.' USING ERRCODE='23514'; END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.prevent_circular_ancestry() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER prevent_circular_ancestry BEFORE INSERT OR UPDATE ON public.relationships FOR EACH ROW EXECUTE FUNCTION public.prevent_circular_ancestry();
DROP POLICY "Owners delete relationships" ON public.relationships;
CREATE POLICY "Owners and editors delete relationships" ON public.relationships FOR DELETE TO authenticated USING ((select public.has_family_access(family_id, 'editor')));