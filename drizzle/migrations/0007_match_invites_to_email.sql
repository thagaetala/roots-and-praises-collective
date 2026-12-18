CREATE OR REPLACE FUNCTION public.accept_family_invite(invite_token uuid)
RETURNS TABLE (family_id uuid, role text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  current_family_id uuid;
  invited_role text;
  required_email text;
  current_user_id uuid := auth.uid();
  current_email text := lower(COALESCE(auth.jwt() ->> 'email', ''));
BEGIN
  IF current_user_id IS NULL THEN
    RAISE EXCEPTION 'A signed-in account is required to accept an invitation';
  END IF;

  SELECT fi.family_id, fi.role, lower(COALESCE(fi.invited_email, ''))
    INTO current_family_id, invited_role, required_email
    FROM public.family_invites AS fi
   WHERE fi.token = invite_token
     AND fi.accepted_at IS NULL
     AND fi.expires_at > now()
   FOR UPDATE;

  IF current_family_id IS NULL THEN
    RAISE EXCEPTION 'This invitation is invalid, expired, or already used';
  END IF;
  IF required_email <> '' AND required_email <> current_email THEN
    RAISE EXCEPTION 'This invitation was created for a different email address';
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