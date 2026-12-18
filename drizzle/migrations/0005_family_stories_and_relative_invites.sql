CREATE TABLE public.family_stories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id uuid NOT NULL REFERENCES public.families(id) ON DELETE CASCADE,
  title text NOT NULL DEFAULT 'Our family story',
  story_content text NOT NULL,
  created_by uuid NOT NULL REFERENCES public.profiles(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX family_stories_family_created_idx ON public.family_stories (family_id, created_at DESC);
CREATE INDEX family_stories_created_by_idx ON public.family_stories (created_by);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.family_stories TO authenticated;
GRANT ALL ON public.family_stories TO service_role;
ALTER TABLE public.family_stories ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Collaborators read family stories" ON public.family_stories FOR SELECT TO authenticated USING (public.has_family_access(family_id, 'viewer'));
CREATE POLICY "Editors create family stories" ON public.family_stories FOR INSERT TO authenticated WITH CHECK (created_by = (select auth.uid()) AND public.has_family_access(family_id, 'editor'));
CREATE POLICY "Editors update family stories" ON public.family_stories FOR UPDATE TO authenticated USING (public.has_family_access(family_id, 'editor')) WITH CHECK (public.has_family_access(family_id, 'editor'));
CREATE POLICY "Owners delete family stories" ON public.family_stories FOR DELETE TO authenticated USING (public.has_family_access(family_id, 'owner'));

CREATE TABLE public.family_invites (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id uuid NOT NULL REFERENCES public.families(id) ON DELETE CASCADE,
  token uuid NOT NULL UNIQUE DEFAULT gen_random_uuid(),
  invited_email text,
  role text NOT NULL DEFAULT 'viewer' CHECK (role IN ('editor', 'viewer')),
  created_by uuid NOT NULL REFERENCES public.profiles(id),
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '14 days'),
  accepted_at timestamptz,
  accepted_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX family_invites_family_expires_idx ON public.family_invites (family_id, expires_at DESC);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.family_invites TO authenticated;
GRANT ALL ON public.family_invites TO service_role;
ALTER TABLE public.family_invites ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Owners read family invitations" ON public.family_invites FOR SELECT TO authenticated USING (public.has_family_access(family_id, 'owner'));
CREATE POLICY "Owners create family invitations" ON public.family_invites FOR INSERT TO authenticated WITH CHECK (created_by = (select auth.uid()) AND public.has_family_access(family_id, 'owner'));
CREATE POLICY "Owners update family invitations" ON public.family_invites FOR UPDATE TO authenticated USING (public.has_family_access(family_id, 'owner')) WITH CHECK (public.has_family_access(family_id, 'owner'));
CREATE POLICY "Owners delete family invitations" ON public.family_invites FOR DELETE TO authenticated USING (public.has_family_access(family_id, 'owner'));

CREATE OR REPLACE FUNCTION public.accept_family_invite(invite_token uuid)
RETURNS TABLE (family_id uuid, role text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  current_family_id uuid;
  invited_role text;
  current_user_id uuid := auth.uid();
BEGIN
  IF current_user_id IS NULL THEN
    RAISE EXCEPTION 'A signed-in account is required to accept an invitation';
  END IF;

  SELECT fi.family_id, fi.role
    INTO current_family_id, invited_role
    FROM public.family_invites AS fi
   WHERE fi.token = invite_token
     AND fi.accepted_at IS NULL
     AND fi.expires_at > now()
   FOR UPDATE;

  IF current_family_id IS NULL THEN
    RAISE EXCEPTION 'This invitation is invalid, expired, or already used';
  END IF;

  INSERT INTO public.family_roles (family_id, user_id, role)
  VALUES (current_family_id, current_user_id, invited_role)
  ON CONFLICT (family_id, user_id) DO NOTHING;

  UPDATE public.family_invites AS fi
     SET accepted_at = now(), accepted_by = current_user_id
   WHERE fi.token = invite_token AND fi.accepted_at IS NULL;

  RETURN QUERY SELECT current_family_id, invited_role;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.accept_family_invite(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.accept_family_invite(uuid) TO authenticated;