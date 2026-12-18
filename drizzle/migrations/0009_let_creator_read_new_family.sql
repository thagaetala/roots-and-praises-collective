CREATE OR REPLACE FUNCTION public.has_family_access(target_family_id uuid, minimum_role text DEFAULT 'viewer'::text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT EXISTS (
    SELECT 1 FROM public.family_roles AS fr
    WHERE fr.family_id = target_family_id
      AND fr.user_id = (select auth.uid())
      AND CASE minimum_role
        WHEN 'viewer' THEN fr.role IN ('owner', 'editor', 'viewer')
        WHEN 'editor' THEN fr.role IN ('owner', 'editor')
        WHEN 'owner' THEN fr.role = 'owner'
        ELSE false
      END
  ) OR (
    minimum_role IN ('viewer', 'editor', 'owner')
    AND EXISTS (
      SELECT 1 FROM public.families AS f
      WHERE f.id = target_family_id AND f.created_by = (select auth.uid())
    )
  )
$function$;

DROP POLICY "Collaborators read families" ON public.families;
CREATE POLICY "Collaborators read families" ON public.families
  FOR SELECT TO authenticated
  USING (created_by = (select auth.uid()) OR public.has_family_access(id, 'viewer'));