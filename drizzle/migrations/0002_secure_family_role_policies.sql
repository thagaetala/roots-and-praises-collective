DROP POLICY "Family members read collaborators" ON public.family_roles;
DROP POLICY "Family members create permitted collaborator roles" ON public.family_roles;
DROP POLICY "Owners change collaborator roles" ON public.family_roles;
DROP POLICY "Owners remove collaborators" ON public.family_roles;
CREATE POLICY "Family members read collaborators" ON public.family_roles FOR SELECT TO authenticated
USING (user_id = (select auth.uid()) OR public.has_family_access(family_id, 'viewer'));
CREATE POLICY "Family members create permitted collaborator roles" ON public.family_roles FOR INSERT TO authenticated
WITH CHECK (
  (user_id = (select auth.uid()) AND role = 'owner' AND EXISTS (
    SELECT 1 FROM public.families AS f WHERE f.id = family_roles.family_id AND f.created_by = (select auth.uid())
  ))
  OR
  (role IN ('editor', 'viewer') AND public.has_family_access(family_id, 'owner'))
);
CREATE POLICY "Owners change collaborator roles" ON public.family_roles FOR UPDATE TO authenticated
USING (public.has_family_access(family_id, 'owner'))
WITH CHECK (public.has_family_access(family_id, 'owner') AND (user_id <> (select auth.uid()) OR role = 'owner'));
CREATE POLICY "Owners remove collaborators" ON public.family_roles FOR DELETE TO authenticated
USING (public.has_family_access(family_id, 'owner') AND user_id <> (select auth.uid()));