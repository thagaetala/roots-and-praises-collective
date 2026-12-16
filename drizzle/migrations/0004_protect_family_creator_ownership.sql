CREATE FUNCTION public.prevent_family_creator_change()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.created_by IS DISTINCT FROM OLD.created_by THEN
    RAISE EXCEPTION 'A family creator cannot be changed';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.prevent_family_creator_change() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER prevent_family_creator_change
BEFORE UPDATE OF created_by ON public.families
FOR EACH ROW EXECUTE FUNCTION public.prevent_family_creator_change();