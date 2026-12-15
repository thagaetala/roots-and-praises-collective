DROP POLICY "Creators add themselves as owner" ON public.family_roles;
DROP POLICY "Owners add collaborators" ON public.family_roles;
CREATE POLICY "Family members create permitted collaborator roles" ON public.family_roles FOR INSERT TO authenticated
WITH CHECK (
  (user_id = (select auth.uid()) AND role = 'owner' AND EXISTS (
    SELECT 1 FROM public.families AS f WHERE f.id = family_roles.family_id AND f.created_by = (select auth.uid())
  ))
  OR
  (role IN ('editor', 'viewer') AND EXISTS (
    SELECT 1 FROM public.family_roles AS own_role
    WHERE own_role.family_id = family_roles.family_id AND own_role.user_id = (select auth.uid()) AND own_role.role = 'owner'
  ))
);