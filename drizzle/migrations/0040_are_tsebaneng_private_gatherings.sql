CREATE TABLE public.family_gatherings (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 family_id uuid NOT NULL REFERENCES public.families(id) ON DELETE CASCADE,
 title text NOT NULL,
 theme_or_motto text NOT NULL DEFAULT '', description text NOT NULL DEFAULT '', programme text NOT NULL DEFAULT '',
 start_date date, end_date date, start_time text NOT NULL DEFAULT '',
 venue_name text NOT NULL DEFAULT '', venue_address text NOT NULL DEFAULT '', host_family_label text NOT NULL DEFAULT '',
 host_person_id uuid, host_user_id uuid,
 contribution_target_amount numeric(12,2) CHECK (contribution_target_amount IS NULL OR contribution_target_amount >= 0),
 currency text NOT NULL DEFAULT 'ZAR', payment_instructions text NOT NULL DEFAULT '',
 show_individual_amounts boolean NOT NULL DEFAULT true,
 status text NOT NULL DEFAULT 'upcoming' CHECK (status IN ('upcoming','completed','cancelled')),
 album_id uuid,
 created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE (family_id,id),
 FOREIGN KEY (family_id,host_person_id) REFERENCES public.persons(family_id,id) ON DELETE SET NULL (host_person_id),
 FOREIGN KEY (family_id,host_user_id) REFERENCES public.family_roles(family_id,user_id) ON DELETE SET NULL (host_user_id),
 FOREIGN KEY (family_id,album_id) REFERENCES public.albums(family_id,id) ON DELETE SET NULL (album_id),
 CHECK (end_date IS NULL OR start_date IS NULL OR end_date >= start_date)
);
COMMENT ON COLUMN public.family_gatherings.created_by IS 'Required by insert policy for app writes; nullable so deleting a profile preserves shared gatherings.';
COMMENT ON COLUMN public.family_gatherings.show_individual_amounts IS 'Presentation preference only; all family collaborators can read ledger amounts under the requested SELECT policy.';
CREATE TABLE public.gathering_rsvps (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), family_id uuid NOT NULL REFERENCES public.families(id) ON DELETE CASCADE,
 gathering_id uuid NOT NULL, user_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL, person_id uuid,
 attendee_name text NOT NULL, rsvp_status text NOT NULL DEFAULT 'attending' CHECK (rsvp_status IN ('attending','maybe','declined')),
 guest_count integer NOT NULL DEFAULT 1 CHECK (guest_count >= 1 AND guest_count <= 50), notes text NOT NULL DEFAULT '',
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY (family_id,gathering_id) REFERENCES public.family_gatherings(family_id,id) ON DELETE CASCADE,
 FOREIGN KEY (family_id,person_id) REFERENCES public.persons(family_id,id) ON DELETE SET NULL (person_id)
);
CREATE UNIQUE INDEX gathering_rsvps_one_user ON public.gathering_rsvps(gathering_id,user_id) WHERE user_id IS NOT NULL;
CREATE TABLE public.gathering_contributions (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), family_id uuid NOT NULL REFERENCES public.families(id) ON DELETE CASCADE,
 gathering_id uuid NOT NULL, contributor_user_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL, contributor_person_id uuid,
 contributor_name text NOT NULL, contribution_kind text NOT NULL DEFAULT 'financial' CHECK (contribution_kind IN ('financial','in_kind','task')),
 item_title text NOT NULL DEFAULT '', amount numeric(12,2) CHECK (amount IS NULL OR amount >= 0),
 payment_method text NOT NULL DEFAULT '' CHECK (payment_method IN ('','EFT','Cash','In-kind','Other')),
 reference_note text NOT NULL DEFAULT '',
 status text NOT NULL DEFAULT 'pledged' CHECK (status IN ('pledged','paid_pending_confirmation','confirmed')),
 confirmed_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL, confirmed_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY (family_id,gathering_id) REFERENCES public.family_gatherings(family_id,id) ON DELETE CASCADE,
 FOREIGN KEY (family_id,contributor_person_id) REFERENCES public.persons(family_id,id) ON DELETE SET NULL (contributor_person_id),
 CHECK ((status='confirmed' AND confirmed_at IS NOT NULL) OR (status<>'confirmed' AND confirmed_at IS NULL AND confirmed_by IS NULL))
);
CREATE INDEX family_gatherings_family_date ON public.family_gatherings(family_id,start_date DESC);
CREATE INDEX family_gatherings_host_person ON public.family_gatherings(host_person_id);
CREATE INDEX family_gatherings_host_user ON public.family_gatherings(host_user_id);
CREATE INDEX family_gatherings_album ON public.family_gatherings(album_id);
CREATE INDEX family_gatherings_creator ON public.family_gatherings(created_by);
CREATE INDEX gathering_rsvps_gathering ON public.gathering_rsvps(gathering_id);
CREATE INDEX gathering_rsvps_family_gathering ON public.gathering_rsvps(family_id,gathering_id);
CREATE INDEX gathering_rsvps_user ON public.gathering_rsvps(user_id);
CREATE INDEX gathering_rsvps_person ON public.gathering_rsvps(person_id);
CREATE INDEX gathering_contributions_gathering ON public.gathering_contributions(gathering_id);
CREATE INDEX gathering_contributions_family_gathering ON public.gathering_contributions(family_id,gathering_id);
CREATE INDEX gathering_contributions_user ON public.gathering_contributions(contributor_user_id);
CREATE INDEX gathering_contributions_person ON public.gathering_contributions(contributor_person_id);
CREATE INDEX gathering_contributions_confirmer ON public.gathering_contributions(confirmed_by);
GRANT SELECT,INSERT,UPDATE,DELETE ON public.family_gatherings,public.gathering_rsvps,public.gathering_contributions TO authenticated;
GRANT ALL ON public.family_gatherings,public.gathering_rsvps,public.gathering_contributions TO service_role;
REVOKE ALL ON public.family_gatherings,public.gathering_rsvps,public.gathering_contributions FROM anon;
ALTER TABLE public.family_gatherings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gathering_rsvps ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gathering_contributions ENABLE ROW LEVEL SECURITY;
CREATE POLICY gathering_read ON public.family_gatherings FOR SELECT TO authenticated USING (family_id IN (SELECT public.accessible_family_ids('viewer')));
CREATE POLICY gathering_add ON public.family_gatherings FOR INSERT TO authenticated WITH CHECK (family_id IN (SELECT public.accessible_family_ids('editor')) AND created_by=(SELECT auth.uid()));
CREATE POLICY gathering_edit ON public.family_gatherings FOR UPDATE TO authenticated USING (family_id IN (SELECT public.accessible_family_ids('editor')) OR (host_user_id=(SELECT auth.uid()) AND family_id IN (SELECT public.accessible_family_ids('viewer')))) WITH CHECK (family_id IN (SELECT public.accessible_family_ids('editor')) OR (host_user_id=(SELECT auth.uid()) AND family_id IN (SELECT public.accessible_family_ids('viewer'))));
CREATE POLICY gathering_remove ON public.family_gatherings FOR DELETE TO authenticated USING (family_id IN (SELECT public.accessible_family_ids('owner')));
CREATE POLICY rsvp_read ON public.gathering_rsvps FOR SELECT TO authenticated USING (family_id IN (SELECT public.accessible_family_ids('viewer')));
CREATE POLICY rsvp_add ON public.gathering_rsvps FOR INSERT TO authenticated WITH CHECK (family_id IN (SELECT public.accessible_family_ids('viewer')) AND (user_id=(SELECT auth.uid()) OR family_id IN (SELECT public.accessible_family_ids('editor'))));
CREATE POLICY rsvp_edit ON public.gathering_rsvps FOR UPDATE TO authenticated USING (family_id IN (SELECT public.accessible_family_ids('editor')) OR (user_id=(SELECT auth.uid()) AND family_id IN (SELECT public.accessible_family_ids('viewer')))) WITH CHECK (family_id IN (SELECT public.accessible_family_ids('editor')) OR (user_id=(SELECT auth.uid()) AND family_id IN (SELECT public.accessible_family_ids('viewer'))));
CREATE POLICY rsvp_remove ON public.gathering_rsvps FOR DELETE TO authenticated USING (family_id IN (SELECT public.accessible_family_ids('owner')) OR (user_id=(SELECT auth.uid()) AND family_id IN (SELECT public.accessible_family_ids('viewer'))));
CREATE POLICY contribution_read ON public.gathering_contributions FOR SELECT TO authenticated USING (family_id IN (SELECT public.accessible_family_ids('viewer')));
CREATE POLICY contribution_add ON public.gathering_contributions FOR INSERT TO authenticated WITH CHECK (family_id IN (SELECT public.accessible_family_ids('viewer')) AND (family_id IN (SELECT public.accessible_family_ids('editor')) OR (contributor_user_id=(SELECT auth.uid()) AND status IN ('pledged','paid_pending_confirmation') AND confirmed_by IS NULL AND confirmed_at IS NULL)));
CREATE POLICY contribution_edit ON public.gathering_contributions FOR UPDATE TO authenticated USING (family_id IN (SELECT public.accessible_family_ids('viewer')) AND (family_id IN (SELECT public.accessible_family_ids('editor')) OR EXISTS (SELECT 1 FROM public.family_gatherings g WHERE g.id=gathering_contributions.gathering_id AND g.family_id=gathering_contributions.family_id AND g.host_user_id=(SELECT auth.uid()) AND gathering_contributions.contributor_user_id IS DISTINCT FROM (SELECT auth.uid())) OR (contributor_user_id=(SELECT auth.uid()) AND status IN ('pledged','paid_pending_confirmation') AND confirmed_by IS NULL))) WITH CHECK (family_id IN (SELECT public.accessible_family_ids('viewer')) AND (family_id IN (SELECT public.accessible_family_ids('editor')) OR EXISTS (SELECT 1 FROM public.family_gatherings g WHERE g.id=gathering_contributions.gathering_id AND g.family_id=gathering_contributions.family_id AND g.host_user_id=(SELECT auth.uid()) AND gathering_contributions.contributor_user_id IS DISTINCT FROM (SELECT auth.uid())) OR (contributor_user_id=(SELECT auth.uid()) AND status IN ('pledged','paid_pending_confirmation') AND confirmed_by IS NULL AND confirmed_at IS NULL)));
CREATE POLICY contribution_remove ON public.gathering_contributions FOR DELETE TO authenticated USING (family_id IN (SELECT public.accessible_family_ids('viewer')) AND (family_id IN (SELECT public.accessible_family_ids('owner')) OR (contributor_user_id=(SELECT auth.uid()) AND status<>'confirmed')));
CREATE FUNCTION public.guard_gathering_record() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
BEGIN
 IF TG_OP='UPDATE' THEN
  IF NEW.id IS DISTINCT FROM OLD.id THEN RAISE EXCEPTION 'A record id cannot be changed' USING ERRCODE='42501'; END IF;
  IF TG_TABLE_NAME IN ('gathering_rsvps','gathering_contributions') AND NEW.gathering_id IS DISTINCT FROM OLD.gathering_id THEN RAISE EXCEPTION 'A record cannot be moved to another gathering' USING ERRCODE='42501'; END IF;
  IF current_user IN ('anon','authenticated') THEN
   IF TG_TABLE_NAME='gathering_rsvps' AND NEW.user_id IS DISTINCT FROM OLD.user_id THEN RAISE EXCEPTION 'RSVP account attribution cannot be changed' USING ERRCODE='42501'; END IF;
   IF TG_TABLE_NAME='gathering_contributions' AND NEW.contributor_user_id IS DISTINCT FROM OLD.contributor_user_id THEN RAISE EXCEPTION 'Contributor account attribution cannot be changed' USING ERRCODE='42501'; END IF;
  END IF;
 END IF;
 RETURN NEW;
END $$;
CREATE FUNCTION public.stamp_gathering_confirmation() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
DECLARE may_confirm boolean;
BEGIN
 IF current_user NOT IN ('anon','authenticated') THEN RETURN NEW; END IF;
 IF NEW.status='confirmed' THEN
  may_confirm := public.has_family_access(NEW.family_id,'editor') OR (
   public.has_family_access(NEW.family_id,'viewer') AND NEW.contributor_user_id IS DISTINCT FROM (SELECT auth.uid()) AND EXISTS (
    SELECT 1 FROM public.family_gatherings g WHERE g.family_id=NEW.family_id AND g.id=NEW.gathering_id AND g.host_user_id=(SELECT auth.uid())
   )
  );
  IF NOT may_confirm THEN RAISE EXCEPTION 'Only an Editor or authorised host can confirm this contribution' USING ERRCODE='42501'; END IF;
  IF TG_OP='UPDATE' AND OLD.status='confirmed' THEN
   NEW.confirmed_by:=OLD.confirmed_by; NEW.confirmed_at:=OLD.confirmed_at;
  ELSE NEW.confirmed_by:=(SELECT auth.uid()); NEW.confirmed_at:=now(); END IF;
 ELSE
  IF TG_OP='UPDATE' AND OLD.status='confirmed' AND NOT public.has_family_access(NEW.family_id,'editor') AND NOT (public.has_family_access(NEW.family_id,'viewer') AND NEW.contributor_user_id IS DISTINCT FROM (SELECT auth.uid()) AND EXISTS (SELECT 1 FROM public.family_gatherings g WHERE g.family_id=NEW.family_id AND g.id=NEW.gathering_id AND g.host_user_id=(SELECT auth.uid()))) THEN
   RAISE EXCEPTION 'A confirmed contribution cannot be changed by its contributor' USING ERRCODE='42501';
  END IF;
  IF NEW.confirmed_by IS NOT NULL OR NEW.confirmed_at IS NOT NULL THEN
   IF TG_OP='UPDATE' AND OLD.status='confirmed' THEN NEW.confirmed_by:=NULL; NEW.confirmed_at:=NULL;
   ELSE RAISE EXCEPTION 'Confirmation details are set only when a contribution is confirmed' USING ERRCODE='42501'; END IF;
  END IF;
 END IF;
 RETURN NEW;
END $$;
REVOKE EXECUTE ON FUNCTION public.guard_gathering_record(),public.stamp_gathering_confirmation() FROM PUBLIC,anon,authenticated;
DO $$ DECLARE t text; BEGIN
 FOREACH t IN ARRAY ARRAY['family_gatherings','gathering_rsvps','gathering_contributions'] LOOP
  EXECUTE format('CREATE TRIGGER lock_record_family BEFORE UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.lock_record_family_and_attribution(%L)',t,CASE WHEN t='family_gatherings' THEN 'created_by' ELSE '' END);
  EXECUTE format('CREATE TRIGGER keep_saved_time BEFORE INSERT OR UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.keep_saved_time()',t);
  EXECUTE format('CREATE TRIGGER set_updated_at BEFORE UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.set_updated_at()',t);
  EXECUTE format('CREATE TRIGGER guard_gathering_record BEFORE UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.guard_gathering_record()',t);
 END LOOP;
END $$;
CREATE TRIGGER stamp_gathering_confirmation BEFORE INSERT OR UPDATE ON public.gathering_contributions FOR EACH ROW EXECUTE FUNCTION public.stamp_gathering_confirmation();