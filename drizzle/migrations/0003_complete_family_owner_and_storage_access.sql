CREATE OR REPLACE FUNCTION public.has_family_access(target_family_id uuid, minimum_role text DEFAULT 'viewer')
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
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
    minimum_role = 'owner'
    AND EXISTS (
      SELECT 1 FROM public.families AS f
      WHERE f.id = target_family_id AND f.created_by = (select auth.uid())
    )
  )
$$;

DROP POLICY "Owners change collaborator roles" ON public.family_roles;
CREATE POLICY "Owners change other collaborator roles" ON public.family_roles FOR UPDATE TO authenticated
USING (public.has_family_access(family_id, 'owner') AND user_id <> (select auth.uid()))
WITH CHECK (public.has_family_access(family_id, 'owner') AND user_id <> (select auth.uid()));

CREATE FUNCTION public.storage_path_family_id(path text)
RETURNS uuid
LANGUAGE sql
IMMUTABLE
SET search_path = public
AS $$
  SELECT CASE
    WHEN split_part(path, '/', 1) ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    THEN split_part(path, '/', 1)::uuid
    ELSE NULL
  END
$$;
REVOKE EXECUTE ON FUNCTION public.storage_path_family_id(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.storage_path_family_id(text) TO authenticated, service_role;

CREATE POLICY "Family collaborators view heritage media files" ON storage.objects FOR SELECT TO authenticated
USING (bucket_id = 'heritage-media' AND public.has_family_access(public.storage_path_family_id(name), 'viewer'));
CREATE POLICY "Family editors upload heritage media files" ON storage.objects FOR INSERT TO authenticated
WITH CHECK (bucket_id = 'heritage-media' AND public.has_family_access(public.storage_path_family_id(name), 'editor'));
CREATE POLICY "Family editors update heritage media files" ON storage.objects FOR UPDATE TO authenticated
USING (bucket_id = 'heritage-media' AND public.has_family_access(public.storage_path_family_id(name), 'editor'))
WITH CHECK (bucket_id = 'heritage-media' AND public.has_family_access(public.storage_path_family_id(name), 'editor'));
CREATE POLICY "Family owners delete heritage media files" ON storage.objects FOR DELETE TO authenticated
USING (bucket_id = 'heritage-media' AND public.has_family_access(public.storage_path_family_id(name), 'owner'));