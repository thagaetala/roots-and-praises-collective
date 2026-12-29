CREATE TABLE public.person_duplicate_dismissals (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 family_id uuid NOT NULL REFERENCES public.families(id) ON DELETE CASCADE,
 person_a_id uuid NOT NULL,
 person_b_id uuid NOT NULL,
 dismissed_by uuid DEFAULT auth.uid() REFERENCES public.profiles(id) ON DELETE SET NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 CHECK (person_a_id < person_b_id),
 UNIQUE (family_id, person_a_id, person_b_id),
 FOREIGN KEY (family_id, person_a_id) REFERENCES public.persons(family_id, id) ON DELETE CASCADE,
 FOREIGN KEY (family_id, person_b_id) REFERENCES public.persons(family_id, id) ON DELETE CASCADE
);
CREATE INDEX person_duplicate_dismissals_a_idx ON public.person_duplicate_dismissals(person_a_id);
CREATE INDEX person_duplicate_dismissals_b_idx ON public.person_duplicate_dismissals(person_b_id);
CREATE INDEX person_duplicate_dismissals_actor_idx ON public.person_duplicate_dismissals(dismissed_by);
GRANT SELECT, INSERT, DELETE ON public.person_duplicate_dismissals TO authenticated;
GRANT ALL ON public.person_duplicate_dismissals TO service_role;
ALTER TABLE public.person_duplicate_dismissals ENABLE ROW LEVEL SECURITY;
CREATE POLICY read_family_dismissals ON public.person_duplicate_dismissals FOR SELECT TO authenticated USING (family_id IN (SELECT public.accessible_family_ids('viewer')));
CREATE POLICY dismiss_family_pair ON public.person_duplicate_dismissals FOR INSERT TO authenticated WITH CHECK (family_id IN (SELECT public.accessible_family_ids('owner')) AND dismissed_by = (SELECT auth.uid()));
CREATE POLICY undo_family_dismissal ON public.person_duplicate_dismissals FOR DELETE TO authenticated USING (family_id IN (SELECT public.accessible_family_ids('owner')));
CREATE TRIGGER lock_record_family BEFORE UPDATE ON public.person_duplicate_dismissals FOR EACH ROW EXECUTE FUNCTION public.lock_record_family_and_attribution('');
CREATE TRIGGER keep_saved_time BEFORE INSERT OR UPDATE ON public.person_duplicate_dismissals FOR EACH ROW EXECUTE FUNCTION public.keep_saved_time();