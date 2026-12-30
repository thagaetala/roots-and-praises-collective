import { useMutation } from "@tanstack/react-query";
import { useState, type FormEvent, type ReactNode } from "react";
import { ChoiceCards } from "@/components/approximate-date-picker";
import { controlClass, Field, FormError, SubmitButton } from "@/components/form-fields";
import { PersonSearchPicker } from "@/components/person-search-picker";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import type { FamilyWorkspace } from "@/hooks/use-family-workspace";
import { supabase } from "@/integrations/supabase/client";
import {
  currentRsvps,
  MOST_GUESTS,
  readRand,
  type Contribution,
  type ContributionKind,
  type Gathering,
  type Rsvp,
  type RsvpStatus,
} from "@/lib/gatherings";
import { getPersonDisplayName, type Person } from "@/lib/heritage-data";

const inputClass = "h-12 min-w-0 rounded-xl";

function FormPart({ title, children }: { title: string; children: ReactNode }) {
  return (
    <fieldset className="min-w-0 space-y-4 border-t border-border pt-5">
      <legend className="heritage-display float-left mb-4 w-full text-xl">{title}</legend>
      <div className="clear-both space-y-4">{children}</div>
    </fieldset>
  );
}

function SwitchRow({
  id,
  label,
  hint,
  checked,
  onChange,
}: {
  id: string;
  label: string;
  hint: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label
      htmlFor={id}
      className="grid min-h-12 cursor-pointer grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-xl border border-input bg-background px-3 py-2.5"
    >
      <span className="min-w-0">
        <span id={`${id}-label`} className="block text-sm font-medium">
          {label}
        </span>
        <span id={`${id}-hint`} className="mt-1 block text-xs leading-5 text-muted-foreground">
          {hint}
        </span>
      </span>
      <Switch
        id={id}
        checked={checked}
        onCheckedChange={onChange}
        aria-labelledby={`${id}-label`}
        aria-describedby={`${id}-hint`}
      />
    </label>
  );
}

export function GatheringForm({
  data,
  userId,
  gathering,
  onSaved,
}: {
  data: FamilyWorkspace;
  userId: string;
  gathering?: Gathering;
  /** `albumProblem` when the gathering was saved but its photo album was not. */
  onSaved: (gathering: Gathering, albumProblem: boolean) => void;
}) {
  // A host who is a Viewer can change everything except who hosts and the family's albums.
  const canEdit = data.role !== "viewer";
  const [title, setTitle] = useState(gathering?.title ?? "");
  const [theme, setTheme] = useState(gathering?.theme_or_motto ?? "");
  const [description, setDescription] = useState(gathering?.description ?? "");
  const [startDate, setStartDate] = useState(gathering?.start_date ?? "");
  const [endDate, setEndDate] = useState(gathering?.end_date ?? "");
  const [startTime, setStartTime] = useState(gathering?.start_time ?? "");
  const [venue, setVenue] = useState(gathering?.venue_name ?? "");
  const [address, setAddress] = useState(gathering?.venue_address ?? "");
  const [programme, setProgramme] = useState(gathering?.programme ?? "");
  const [hostFamily, setHostFamily] = useState(gathering?.host_family_label ?? "");
  const [hostPersonId, setHostPersonId] = useState(gathering?.host_person_id ?? "");
  const [hostUserId, setHostUserId] = useState(gathering?.host_user_id ?? "");
  const [target, setTarget] = useState(
    gathering?.contribution_target_amount ? String(gathering.contribution_target_amount) : "",
  );
  const [payment, setPayment] = useState(gathering?.payment_instructions ?? "");
  const [showAmounts, setShowAmounts] = useState(gathering?.show_individual_amounts ?? true);
  const [status, setStatus] = useState(gathering?.status ?? "upcoming");
  const [makeAlbum, setMakeAlbum] = useState(false);
  const [error, setError] = useState("");

  const save = useMutation({
    mutationFn: async (targetAmount: number | null) => {
      const details = {
        title: title.trim(),
        theme_or_motto: theme.trim(),
        description: description.trim(),
        start_date: startDate || null,
        end_date: endDate || null,
        start_time: startTime,
        venue_name: venue.trim(),
        venue_address: address.trim(),
        programme: programme.trim(),
        host_family_label: hostFamily.trim(),
        host_person_id: hostPersonId || null,
        contribution_target_amount: targetAmount,
        payment_instructions: payment.trim(),
        show_individual_amounts: showAmounts,
        status,
        ...(canEdit ? { host_user_id: hostUserId || null } : {}),
      };
      const table = supabase.from("family_gatherings");
      const result = gathering
        ? await table.update(details).eq("id", gathering.id).select().single()
        : await table
            .insert({ ...details, family_id: data.family.id, created_by: userId })
            .select()
            .single();
      if (result.error) throw result.error;
      if (!makeAlbum) return { saved: result.data, albumProblem: false };
      const album = await supabase.rpc("create_gathering_album", {
        p_family_id: data.family.id,
        p_gathering_id: result.data.id,
      });
      return {
        saved: album.error ? result.data : { ...result.data, album_id: album.data },
        albumProblem: Boolean(album.error),
      };
    },
    onSuccess: ({ saved, albumProblem }) => onSaved(saved, albumProblem),
    onError: () =>
      setError("We couldn't save this gathering. Check your connection and your access."),
  });
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    const amount = target.trim() ? readRand(target) : null;
    if (target.trim() && amount === null)
      return setError("Write the target as an amount in rand, for example 15 000.");
    if (endDate && (!startDate || endDate < startDate))
      return setError("The last day can't be before the first day.");
    save.mutate(amount || null);
  };

  return (
    <form onSubmit={submit} className="min-w-0 space-y-5">
      <Field label="Name of the gathering" htmlFor="gathering-title">
        <Input
          id="gathering-title"
          required
          maxLength={200}
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          placeholder="Are Tsebaneng 2027"
          className={inputClass}
        />
      </Field>
      <Field label="Theme or motto (optional)" htmlFor="gathering-theme">
        <Input
          id="gathering-theme"
          value={theme}
          onChange={(event) => setTheme(event.target.value)}
          className={inputClass}
        />
      </Field>
      <Field label="A note to the family (optional)" htmlFor="gathering-note">
        <Textarea
          id="gathering-note"
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          className="min-h-20 rounded-xl"
        />
      </Field>
      {gathering && (
        <Field label="Where things stand" htmlFor="gathering-status">
          <select
            id="gathering-status"
            value={status}
            onChange={(event) => setStatus(event.target.value)}
            className={`${controlClass} min-h-12`}
          >
            <option value="upcoming">Coming up</option>
            <option value="completed">It has taken place</option>
            <option value="cancelled">Cancelled</option>
          </select>
        </Field>
      )}

      <FormPart title="When and where">
        <div className="grid grid-cols-[minmax(0,1fr)] gap-4 sm:grid-cols-2">
          <Field label="First day" htmlFor="gathering-start">
            <Input
              id="gathering-start"
              type="date"
              value={startDate}
              onChange={(event) => setStartDate(event.target.value)}
              className={inputClass}
            />
          </Field>
          <Field label="Last day (optional)" htmlFor="gathering-end">
            <Input
              id="gathering-end"
              type="date"
              value={endDate}
              onChange={(event) => setEndDate(event.target.value)}
              className={inputClass}
            />
          </Field>
        </div>
        <Field label="Starting time" htmlFor="gathering-time">
          <Input
            id="gathering-time"
            type="time"
            value={startTime}
            onChange={(event) => setStartTime(event.target.value)}
            className={inputClass}
          />
        </Field>
        <Field label="Venue" htmlFor="gathering-venue">
          <Input
            id="gathering-venue"
            value={venue}
            onChange={(event) => setVenue(event.target.value)}
            placeholder="A homestead, hall or school"
            className={inputClass}
          />
        </Field>
        <Field label="Address and directions" htmlFor="gathering-address">
          <Textarea
            id="gathering-address"
            value={address}
            onChange={(event) => setAddress(event.target.value)}
            className="min-h-20 rounded-xl"
          />
        </Field>
      </FormPart>

      <FormPart title="Host family">
        <Field
          label="Host family or branch"
          htmlFor="gathering-host"
          hint="This stays with the gathering, so the family can see who hosted each year."
        >
          <Input
            id="gathering-host"
            value={hostFamily}
            onChange={(event) => setHostFamily(event.target.value)}
            placeholder="Piet Motsake Household · Matieleekeng"
            className={inputClass}
          />
        </Field>
        {data.people.length > 0 && (
          <PersonSearchPicker
            label="Host on the family tree (optional)"
            data={data}
            chosen={data.people.find((person) => person.id === hostPersonId)}
            onChange={setHostPersonId}
          />
        )}
        {canEdit && (
          <Field
            label="Who organises for the host? (optional)"
            htmlFor="gathering-host-account"
            hint="They can change this gathering, record answers for others and confirm contributions."
          >
            <select
              id="gathering-host-account"
              value={hostUserId}
              onChange={(event) => setHostUserId(event.target.value)}
              className={`${controlClass} min-h-12`}
            >
              <option value="">Nobody chosen yet</option>
              {data.roles.map((member) => (
                <option key={member.user_id} value={member.user_id}>
                  {member.profiles?.display_name.trim() || "Family relative"}
                </option>
              ))}
            </select>
          </Field>
        )}
      </FormPart>

      <FormPart title="Programme">
        <Field label="Order of the day" htmlFor="gathering-programme">
          <Textarea
            id="gathering-programme"
            value={programme}
            onChange={(event) => setProgramme(event.target.value)}
            placeholder={"09:00 Opening prayer\n10:00 Introductions"}
            className="min-h-32 rounded-xl"
          />
        </Field>
      </FormPart>

      <FormPart title="Contributions">
        <Field label="Target amount in rand (optional)" htmlFor="gathering-target">
          <Input
            id="gathering-target"
            inputMode="decimal"
            value={target}
            onChange={(event) => setTarget(event.target.value)}
            placeholder="15 000"
            className={inputClass}
          />
        </Field>
        <Field
          label="How to pay by EFT or cash"
          htmlFor="gathering-payment"
          hint="Everyone in this family space can read this, and nobody outside it."
        >
          <Textarea
            id="gathering-payment"
            value={payment}
            onChange={(event) => setPayment(event.target.value)}
            placeholder={
              "Bank and account name\nAccount number\nReference to use\nWho collects cash"
            }
            className="min-h-28 rounded-xl"
          />
        </Field>
        <SwitchRow
          id="gathering-amounts"
          label="Show individual contribution amounts"
          hint="When this is off, the list shows “Paid ✓” instead of the amount. Organisers still see amounts. This tidies what the list shows; it is not a lock on the saved amounts."
          checked={showAmounts}
          onChange={setShowAmounts}
        />
      </FormPart>

      {canEdit && !gathering?.album_id && (
        <SwitchRow
          id="gathering-album"
          label="Create a shared photo album for this gathering"
          hint="The album opens from the gathering and from Photos & voices."
          checked={makeAlbum}
          onChange={setMakeAlbum}
        />
      )}
      <FormError message={error} />
      <SubmitButton busy={save.isPending}>
        {gathering ? "Save changes" : "Create gathering"}
      </SubmitButton>
    </form>
  );
}

/** Someone from the tree, or a typed name for a relative who isn't on it. */
function RelativeField({
  data,
  choices,
  personId,
  name,
  onChange,
}: {
  data: FamilyWorkspace;
  choices: Person[];
  personId: string;
  name: string;
  onChange: (personId: string, name: string) => void;
}) {
  return (
    <div className="space-y-4">
      {data.people.length > 0 && (
        <PersonSearchPicker
          label="Find them on the family tree"
          data={data}
          choices={choices}
          chosen={data.people.find((person) => person.id === personId)}
          onChange={(id) => {
            const person = data.people.find((item) => item.id === id);
            onChange(id, person ? getPersonDisplayName(person) : "");
          }}
        />
      )}
      {!personId && (
        <Field
          label={data.people.length ? "Or write their name" : "Their name"}
          htmlFor="relative-name"
        >
          <Input
            id="relative-name"
            maxLength={200}
            value={name}
            onChange={(event) => onChange("", event.target.value)}
            className={inputClass}
          />
        </Field>
      )}
    </div>
  );
}

export function RsvpForm({
  data,
  gathering,
  rsvp,
  onSaved,
}: {
  data: FamilyWorkspace;
  gathering: Gathering;
  rsvp?: Rsvp;
  onSaved: (rsvp: Rsvp) => void;
}) {
  const [personId, setPersonId] = useState("");
  const [name, setName] = useState("");
  const [status, setStatus] = useState<RsvpStatus>(
    (rsvp?.rsvp_status as RsvpStatus | undefined) ?? "attending",
  );
  const [guests, setGuests] = useState(String(rsvp?.guest_count ?? 1));
  const [notes, setNotes] = useState(rsvp?.notes ?? "");
  const [error, setError] = useState("");
  // Someone who already has an answer is changed from the list instead of being added twice.
  const answered = new Set(
    currentRsvps(data.rsvps.filter((item) => item.gathering_id === gathering.id)).map(
      (item) => item.person_id,
    ),
  );
  const save = useMutation({
    mutationFn: async () => {
      const answer = {
        rsvp_status: status,
        guest_count: status === "declined" ? 1 : Number(guests),
        notes: notes.trim(),
      };
      const table = supabase.from("gathering_rsvps");
      const result = rsvp
        ? await table.update(answer).eq("id", rsvp.id).select().single()
        : await table
            .insert({
              ...answer,
              family_id: gathering.family_id,
              gathering_id: gathering.id,
              person_id: personId || null,
              attendee_name: name.trim(),
            })
            .select()
            .single();
      if (result.error) throw result.error;
      return result.data;
    },
    onSuccess: onSaved,
    onError: () => setError("We couldn't save this answer yet. Please try again."),
  });
  return (
    <form
      className="min-w-0 space-y-5"
      onSubmit={(event) => {
        event.preventDefault();
        if (!rsvp && !name.trim()) return setError("Choose or write who is answering.");
        setError("");
        save.mutate();
      }}
    >
      {rsvp ? (
        <p className="text-lg font-semibold">{rsvp.attendee_name}</p>
      ) : (
        <RelativeField
          data={data}
          choices={data.people.filter((person) => person.is_living && !answered.has(person.id))}
          personId={personId}
          name={name}
          onChange={(id, typed) => {
            setPersonId(id);
            setName(typed);
            setError("");
          }}
        />
      )}
      <fieldset className="min-w-0">
        <legend className="mb-2 text-sm font-medium">Their answer</legend>
        <ChoiceCards
          name="rsvp-status"
          className="grid-cols-[minmax(0,1fr)] sm:grid-cols-3"
          value={status}
          onChange={setStatus}
          options={[
            { value: "attending", label: "Attending" },
            { value: "maybe", label: "Maybe" },
            { value: "declined", label: "Can't make it" },
          ]}
        />
      </fieldset>
      {status !== "declined" && (
        <Field label="How many people, including them?" htmlFor="rsvp-guests">
          <Input
            id="rsvp-guests"
            type="number"
            inputMode="numeric"
            required
            min={1}
            max={MOST_GUESTS}
            step={1}
            value={guests}
            onChange={(event) => setGuests(event.target.value)}
            className={inputClass}
          />
        </Field>
      )}
      <Field label="A note (optional)" htmlFor="rsvp-notes">
        <Input
          id="rsvp-notes"
          value={notes}
          onChange={(event) => setNotes(event.target.value)}
          placeholder="Needs transport, for example"
          className={inputClass}
        />
      </Field>
      <FormError message={error} />
      <SubmitButton busy={save.isPending}>Save answer</SubmitButton>
    </form>
  );
}

const ideas: Record<"in_kind" | "task", string[]> = {
  in_kind: ["Marquee", "Sound system", "T-shirts", "Food", "Chairs and tables"],
  task: ["Catering", "Cooking", "Setting up", "Cleaning up", "Programme director"],
};

export function PledgeForm({
  data,
  gathering,
  userId,
  displayName,
  initialKind,
  canRecordForOthers,
  onSaved,
}: {
  data: FamilyWorkspace;
  gathering: Gathering;
  userId: string;
  displayName: string;
  initialKind: ContributionKind;
  /** Owners and Editors also write down what a relative without a phone gives. */
  canRecordForOthers: boolean;
  onSaved: (contribution: Contribution) => void;
}) {
  const [kind, setKind] = useState(initialKind);
  const [who, setWho] = useState<"me" | "relative">("me");
  const [personId, setPersonId] = useState("");
  const [name, setName] = useState("");
  const [amount, setAmount] = useState("");
  const [paid, setPaid] = useState<"later" | "EFT" | "Cash">("later");
  const [item, setItem] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const forRelative = canRecordForOthers && who === "relative";
  const save = useMutation({
    mutationFn: async (rand: number | null) => {
      const result = await supabase
        .from("gathering_contributions")
        .insert({
          family_id: gathering.family_id,
          gathering_id: gathering.id,
          contributor_user_id: forRelative ? null : userId,
          contributor_person_id: (forRelative ? personId : data.myPersonId) || null,
          contributor_name: forRelative ? name.trim() : displayName,
          contribution_kind: kind,
          item_title: kind === "financial" ? "" : item.trim(),
          amount: rand,
          payment_method:
            kind === "in_kind" ? "In-kind" : kind === "financial" && paid !== "later" ? paid : "",
          status:
            kind === "financial" && paid !== "later" ? "paid_pending_confirmation" : "pledged",
          reference_note: note.trim(),
        })
        .select()
        .single();
      if (result.error) throw result.error;
      return result.data;
    },
    onSuccess: onSaved,
    onError: () => setError("We couldn't save this yet. Please try again."),
  });
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    if (forRelative && !name.trim()) return setError("Choose or write who this is from.");
    const rand = kind === "financial" ? readRand(amount) : null;
    if (kind === "financial" && !rand)
      return setError("Write the amount in rand, for example 500.");
    save.mutate(rand);
  };
  return (
    <form onSubmit={submit} className="min-w-0 space-y-5">
      <fieldset className="min-w-0">
        <legend className="mb-2 text-sm font-medium">What would you like to give?</legend>
        <ChoiceCards
          name="pledge-kind"
          className="grid-cols-[minmax(0,1fr)] sm:grid-cols-3"
          value={kind}
          onChange={setKind}
          options={[
            { value: "financial", label: "Money" },
            { value: "in_kind", label: "Something to bring" },
            { value: "task", label: "A task" },
          ]}
        />
      </fieldset>
      {canRecordForOthers && (
        <fieldset className="min-w-0 space-y-4">
          <legend className="mb-2 text-sm font-medium">Who is it from?</legend>
          <ChoiceCards
            name="pledge-who"
            className="grid-cols-[minmax(0,1fr)] sm:grid-cols-2"
            value={who}
            onChange={setWho}
            options={[
              { value: "me", label: "Me" },
              { value: "relative", label: "A relative without a phone" },
            ]}
          />
          {forRelative && (
            <RelativeField
              data={data}
              choices={data.people.filter((person) => person.is_living)}
              personId={personId}
              name={name}
              onChange={(id, typed) => {
                setPersonId(id);
                setName(typed);
                setError("");
              }}
            />
          )}
        </fieldset>
      )}
      {kind === "financial" ? (
        <>
          <Field label="Amount in rand" htmlFor="pledge-amount">
            <Input
              id="pledge-amount"
              inputMode="decimal"
              required
              value={amount}
              onChange={(event) => setAmount(event.target.value)}
              placeholder="500"
              className={`${inputClass} text-lg`}
            />
          </Field>
          <fieldset className="min-w-0">
            <legend className="mb-2 text-sm font-medium">Has it been paid?</legend>
            <ChoiceCards
              name="pledge-paid"
              className="grid-cols-[minmax(0,1fr)]"
              value={paid}
              onChange={setPaid}
              options={
                forRelative
                  ? [
                      { value: "later", label: "Pledged, to be paid later" },
                      { value: "EFT", label: "Paid via EFT" },
                      { value: "Cash", label: "Paid in cash" },
                    ]
                  : [
                      { value: "later", label: "I pledge this and will pay later" },
                      { value: "EFT", label: "I've paid via EFT" },
                      { value: "Cash", label: "I've paid in cash" },
                    ]
              }
            />
          </fieldset>
        </>
      ) : (
        <div className="space-y-3">
          <Field
            label={kind === "task" ? "Which task?" : "What will be brought?"}
            htmlFor="pledge-item"
          >
            <Input
              id="pledge-item"
              required
              maxLength={200}
              value={item}
              onChange={(event) => setItem(event.target.value)}
              className={inputClass}
            />
          </Field>
          <div role="group" aria-label="Ideas" className="flex flex-wrap gap-2">
            {ideas[kind].map((idea) => (
              <button
                key={idea}
                type="button"
                aria-pressed={item === idea}
                onClick={() => setItem(idea)}
                className="min-h-12 cursor-pointer rounded-full border border-border bg-card px-4 text-sm font-medium outline-hidden transition hover:bg-secondary focus-visible:ring-2 focus-visible:ring-ring aria-pressed:border-primary aria-pressed:bg-secondary"
              >
                {idea}
              </button>
            ))}
          </div>
        </div>
      )}
      <Field
        label={kind === "financial" ? "Payment reference or note (optional)" : "A note (optional)"}
        htmlFor="pledge-note"
        hint="Everyone in this family space can read this."
      >
        <Input
          id="pledge-note"
          value={note}
          onChange={(event) => setNote(event.target.value)}
          className={inputClass}
        />
      </Field>
      <FormError message={error} />
      <SubmitButton busy={save.isPending}>Add to the family's list</SubmitButton>
    </form>
  );
}
