CREATE OR REPLACE FUNCTION public.can_view_family_profile(target_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT target_user_id = (select auth.uid()) OR EXISTS (
    SELECT 1
      FROM public.family_roles AS viewer_role
      JOIN public.family_roles AS shared_role ON shared_role.family_id = viewer_role.family_id
     WHERE viewer_role.user_id = (select auth.uid())
       AND shared_role.user_id = target_user_id
  )
$$;
REVOKE EXECUTE ON FUNCTION public.can_view_family_profile(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_view_family_profile(uuid) TO authenticated, service_role;
DROP POLICY "Users manage their own profile" ON public.profiles;
CREATE POLICY "Collaborators read shared family profiles" ON public.profiles FOR SELECT TO authenticated
USING ((select public.can_view_family_profile(id)));
CREATE POLICY "Users create their own profile" ON public.profiles FOR INSERT TO authenticated
WITH CHECK (id = (select auth.uid()));
CREATE POLICY "Users update their own profile" ON public.profiles FOR UPDATE TO authenticated
USING (id = (select auth.uid())) WITH CHECK (id = (select auth.uid()));
CREATE POLICY "Users delete their own profile" ON public.profiles FOR DELETE TO authenticated
USING (id = (select auth.uid()));