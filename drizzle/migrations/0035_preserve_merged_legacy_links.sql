CREATE OR REPLACE FUNCTION public.bridge_previous_relationships()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF TG_OP <> 'INSERT' THEN
    -- A normalized record may already have been moved by an atomic person merge.
    -- Legacy cascades only remove links that still describe the legacy endpoints.
    DELETE FROM public.parent_child_links WHERE id = OLD.id AND family_id=OLD.family_id
      AND parent_person_id=CASE WHEN OLD.relationship_type='parent' THEN OLD.person_id ELSE OLD.related_person_id END
      AND child_person_id=CASE WHEN OLD.relationship_type='parent' THEN OLD.related_person_id ELSE OLD.person_id END;
    DELETE FROM public.unions u WHERE u.id = OLD.id AND u.family_id=OLD.family_id
      AND EXISTS(SELECT 1 FROM public.union_partners WHERE union_id=u.id AND person_id=OLD.person_id)
      AND EXISTS(SELECT 1 FROM public.union_partners WHERE union_id=u.id AND person_id=OLD.related_person_id);
  END IF;
  IF TG_OP <> 'DELETE' THEN
    IF NEW.relationship_type IN ('parent', 'child') THEN
      INSERT INTO public.parent_child_links (id, family_id, parent_person_id, child_person_id, parentage_type_code, certainty_code, source_notes)
      VALUES (NEW.id, NEW.family_id,
        CASE WHEN NEW.relationship_type = 'parent' THEN NEW.person_id ELSE NEW.related_person_id END,
        CASE WHEN NEW.relationship_type = 'parent' THEN NEW.related_person_id ELSE NEW.person_id END,
        CASE WHEN NEW.relationship_subtype IN ('biological', 'adoptive', 'step', 'foster', 'guardian') THEN NEW.relationship_subtype ELSE 'biological' END,
        NEW.certainty, NEW.notes)
      ON CONFLICT (parent_person_id, child_person_id) DO NOTHING;
    ELSIF NEW.relationship_type = 'spouse' THEN
      INSERT INTO public.unions (id, family_id, union_type_code, status_code, certainty_code, notes)
      VALUES (NEW.id, NEW.family_id, CASE WHEN NEW.relationship_subtype = 'unmarried_partner' THEN 'unmarried_partner' END,
        CASE WHEN NEW.relationship_subtype = 'former_spouse' THEN 'former' ELSE 'current' END, NEW.certainty, NEW.notes);
      INSERT INTO public.union_partners (family_id, union_id, person_id)
      VALUES (NEW.family_id, NEW.id, NEW.person_id), (NEW.family_id, NEW.id, NEW.related_person_id);
    END IF;
  END IF;
  RETURN NULL;
END;
$$;
