import { useMutation } from "@tanstack/react-query";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { ArrowRight, LoaderCircle } from "lucide-react";
import { toast } from "sonner";
import { ApproximateDatePicker, ChoiceCards } from "@/components/approximate-date-picker";
import { PeoplePicker } from "@/components/people-picker";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { Database } from "@/integrations/supabase/types";
import { supabase } from "@/integrations/supabase/client";
import { labelOf, noLookups, useHeritageLookups, type Choice } from "@/hooks/use-heritage-lookups";
import {
  MAX_UPLOAD_BYTES,
  originalFile,
  photoFiles,
  PhotoProblem,
  savePortrait,
  THUMB_EDGE,
  uploadAndSave,
  WEB_EDGE,
} from "@/lib/heritage-files";
import {
  birthOf,
  deathOf,
  describeLifeDates,
  findSimilarPeople,
  isMinor,
  noDate,
  readDateDraft,
  toDateDraft,
  wouldCreateAncestryCycle,
  type DateChoice,
  type FamilyLink,
  type FamilyUnion,
  type HeritageDate,
  type Person,
} from "@/lib/heritage-data";

type Clan = Database["public"]["Tables"]["clan_profiles"]["Row"];
type Profile = Database["public"]["Tables"]["profiles"]["Row"];
type PersonDraft = Partial<Database["public"]["Tables"]["persons"]["Insert"]>;
type UploadResult = { added: number; skipped: number };

const controlClass =
  "min-h-11 w-full rounded-xl border border-input bg-background px-3 text-sm text-foreground outline-none transition focus-visible:ring-2 focus-visible:ring-ring";
// Each cultural group with the language usually spoken in it.
const culturalGroups: Record<string, string> = {
  "Pedi / Sepedi": "nso",
  Tswana: "tn",
  Zulu: "zu",
  Xhosa: "xh",
  Venda: "ve",
  Tsonga: "ts",
  Sotho: "st",
  Ndebele: "nr",
  Swati: "ss",
};

export function FormError({ message }: { message: string }) {
  return message ? (
    <p
      role="alert"
      className="rounded-lg border border-destructive/25 bg-destructive/5 px-3 py-2 text-sm text-destructive"
    >
      {message}
    </p>
  ) : null;
}

function SubmitButton({ children, busy }: { children: ReactNode; busy: boolean }) {
  return (
    <Button type="submit" disabled={busy} className="h-12 w-full rounded-xl shadow-none">
      {busy ? (
        <>
          <LoaderCircle className="animate-spin" /> Saving…
        </>
      ) : (
        <>
          {children}
          <ArrowRight />
        </>
      )}
    </Button>
  );
}

function Field({
  label,
  htmlFor,
  children,
  hint,
}: {
  label: string;
  htmlFor: string;
  children: ReactNode;
  hint?: string;
}) {
  return (
    <div className="space-y-2">
      <Label htmlFor={htmlFor}>{label}</Label>
      {children}
      {hint && <p className="text-xs leading-5 text-muted-foreground">{hint}</p>}
    </div>
  );
}

/** The parts of a date as the timeline and memory saving functions take them. */
const eventDateInput = (date: HeritageDate) => ({
  ...(date.year === null ? {} : { p_event_year: date.year }),
  ...(date.month === null ? {} : { p_event_month: date.month }),
  ...(date.day === null ? {} : { p_event_day: date.day }),
  p_date_precision: date.precision,
});

/** The choices of one list. A retired choice is only offered to a record that already uses it. */
function ChoiceOptions({ choices, selected }: { choices: Choice[]; selected: string }) {
  return choices
    .filter((choice) => choice.is_active || choice.code === selected)
    .map((choice) => (
      <option key={choice.code} value={choice.code}>
        {choice.label}
      </option>
    ));
}

/** Saves a new family's cover photo. Returns what went wrong, or null once it is saved. */
async function saveCover(familyId: string, file: File): Promise<string | null> {
  if (!file.type.startsWith("image/")) return "The file you chose is not a photo.";
  if (file.size > MAX_UPLOAD_BYTES) return "The photo you chose is larger than 100 MB.";
  try {
    const [cover] = await photoFiles(familyId, file, WEB_EDGE);
    await uploadAndSave([cover], async () => {
      // Asking for the row back turns a change that was refused into an error.
      const { error } = await supabase
        .from("families")
        .update({ cover_storage_path: cover.path })
        .eq("id", familyId)
        .select("id")
        .single();
      if (error) throw error;
    });
    return null;
  } catch {
    return "The photo could not be saved.";
  }
}

export function NewFamilyForm({
  profileName,
  onCreated,
}: {
  profileName: string;
  onCreated: (familyId: string) => Promise<void>;
}) {
  const [surname, setSurname] = useState("");
  const [motto, setMotto] = useState("");
  const [description, setDescription] = useState("");
  const [fullName, setFullName] = useState(profileName);
  const [birth, setBirth] = useState(noDate);
  const [birthPlace, setBirthPlace] = useState("");
  const [country, setCountry] = useState("ZA");
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const { data: lookups = noLookups } = useHeritageLookups();
  const [error, setError] = useState("");
  const mutation = useMutation({
    mutationFn: async (birthDate: HeritageDate) => {
      const { data: familyId, error: createError } = await supabase.rpc("create_family_space", {
        p_surname: surname.trim(),
        p_motto: motto.trim(),
        p_description: description.trim(),
        p_self_name: fullName.trim(),
        ...(birthDate.year === null ? {} : { p_birth_year: birthDate.year }),
        ...(birthDate.month === null ? {} : { p_birth_month: birthDate.month }),
        ...(birthDate.day === null ? {} : { p_birth_day: birthDate.day }),
        p_birth_precision: birthDate.precision,
        p_birth_place: birthPlace.trim(),
        p_country_code: country,
      });
      if (createError || !familyId) throw createError ?? new Error("No family was returned");
      return { familyId, coverProblem: coverFile ? await saveCover(familyId, coverFile) : null };
    },
    onSuccess: async ({ familyId, coverProblem }) => {
      await onCreated(familyId);
      // Shown last, so the welcome message does not cover it.
      if (coverProblem)
        toast.warning("Your family was created without its cover photo.", {
          description: coverProblem,
          duration: 10_000,
        });
    },
    onError: () => setError("We couldn't create your family yet. Please try again."),
  });

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const { date, problem } = readDateDraft(birth);
    setError(problem ? `Your birth date: ${problem}` : "");
    if (date) mutation.mutate(date);
  };
  return (
    <form onSubmit={submit} className="space-y-4">
      <Field label="Family surname or name" htmlFor="family-surname">
        <Input
          id="family-surname"
          value={surname}
          onChange={(event) => setSurname(event.target.value)}
          placeholder="For example, the Mokoena family"
          required
          className="h-12 rounded-xl"
        />
      </Field>
      <Field label="Your name in the family story" htmlFor="family-self">
        <Input
          id="family-self"
          value={fullName}
          onChange={(event) => setFullName(event.target.value)}
          placeholder="The name your family knows you by"
          required
          className="h-12 rounded-xl"
        />
      </Field>
      <ApproximateDatePicker
        id="family-self-birth"
        label="Your birth date"
        value={birth}
        onChange={setBirth}
      />
      <Field label="Your birthplace or home village" htmlFor="family-village">
        <Input
          id="family-village"
          value={birthPlace}
          onChange={(event) => setBirthPlace(event.target.value)}
          placeholder="Optional"
          className="h-12 rounded-xl"
        />
      </Field>
      <Field label="Your family’s country" htmlFor="family-country">
        <select
          id="family-country"
          value={country}
          onChange={(event) => setCountry(event.target.value)}
          className={controlClass}
        >
          <ChoiceOptions choices={lookups.jurisdictions} selected={country} />
        </select>
      </Field>
      <Field label="A family saying or motto" htmlFor="family-motto">
        <Input
          id="family-motto"
          value={motto}
          onChange={(event) => setMotto(event.target.value)}
          placeholder="Words you want to pass on"
          className="h-12 rounded-xl"
        />
      </Field>
      <Field label="A note about your family" htmlFor="family-description">
        <Textarea
          id="family-description"
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          placeholder="Start anywhere. You can add more later."
          className="min-h-24 rounded-xl"
        />
      </Field>
      <Field
        label="A family cover photograph (optional)"
        htmlFor="family-cover"
        hint="JPG, PNG or WebP · up to 100 MB. You can add this later, too."
      >
        <Input
          id="family-cover"
          type="file"
          accept="image/*"
          onChange={(event) => setCoverFile(event.currentTarget.files?.[0] ?? null)}
          className="h-auto rounded-xl py-2.5 file:mr-3 file:rounded-md file:border-0 file:bg-secondary file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-secondary-foreground"
        />
      </Field>
      <FormError message={error} />
      <SubmitButton busy={mutation.isPending}>Create our family space</SubmitButton>
    </form>
  );
}

type MinorAnswer = "auto" | "minor" | "adult";

/** Names someone in the family who may be the person being added. Nothing is ever merged. */
function SimilarPeople({ people }: { people: Person[] }) {
  return (
    <ul className="mt-2 space-y-1">
      {people.slice(0, 3).map((person) => (
        <li key={person.id}>
          <span className="font-semibold">{person.full_name}</span>
          {[describeLifeDates(person), person.clan_name, person.birth_place]
            .filter(Boolean)
            .map((detail) => ` · ${detail}`)
            .join("")}
        </li>
      ))}
      {people.length > 3 && <li>and {people.length - 3} more</li>}
    </ul>
  );
}

export function PersonForm({
  familyId,
  familyCountry,
  people,
  person,
  clanNames,
  onSaved,
}: {
  familyId: string;
  familyCountry: string;
  people: Person[];
  person?: Person;
  clanNames: string[];
  onSaved: (personId: string, fullName: string) => void;
}) {
  const [fullName, setFullName] = useState(person?.full_name ?? "");
  const [surname, setSurname] = useState(person?.surname ?? "");
  const [gender, setGender] = useState(person?.gender ?? "unspecified");
  const [birth, setBirth] = useState(person ? toDateDraft(birthOf(person)) : noDate);
  const [passedAway, setPassedAway] = useState(person ? !person.is_living : false);
  const [death, setDeath] = useState(person ? toDateDraft(deathOf(person)) : noDate);
  const [minor, setMinor] = useState<MinorAnswer>(
    person?.minor_override == null ? "auto" : person.minor_override ? "minor" : "adult",
  );
  const [birthPlace, setBirthPlace] = useState(person?.birth_place ?? "");
  const [biography, setBiography] = useState(person?.biography ?? "");
  const [clanName, setClanName] = useState(person?.clan_name ?? "");
  const [clanType, setClanType] = useState(person?.clan_affiliation_type ?? "");
  const [praiseName, setPraiseName] = useState(person?.praise_name ?? "");
  const [culturalGroup, setCulturalGroup] = useState(person?.cultural_label ?? "");
  const { data: lookups = noLookups } = useHeritageLookups();
  const [error, setError] = useState("");
  const [askedAboutSimilar, setAskedAboutSimilar] = useState(false);
  const nameInput = useRef<HTMLInputElement>(null);
  const similarQuestion = useRef<HTMLDivElement>(null);
  const similar = person ? [] : findSimilarPeople({ full_name: fullName, surname }, people);
  const asking = askedAboutSimilar && similar.length > 0;
  useEffect(() => {
    if (asking) similarQuestion.current?.focus();
  }, [asking]);

  const country = person?.country_code ?? familyCountry;
  const ageOfMajority =
    lookups.jurisdictions.find((place) => place.code === country)?.minor_age_threshold ?? 18;
  const birthDate = readDateDraft(birth).date ?? null;
  // An exact birth date answers the question by itself.
  const canChooseMinor = !passedAway && birthDate?.precision !== "exact";
  const minorByDate = birthDate === null || isMinor(birthDate, ageOfMajority);

  const mutation = useMutation({
    mutationFn: async (dates: { birth: HeritageDate; death: HeritageDate }) => {
      const draft: PersonDraft = {
        full_name: fullName.trim(),
        surname: surname.trim(),
        gender,
        is_living: !passedAway,
        birth_place: birthPlace.trim(),
        biography: biography.trim(),
        praise_name: praiseName.trim(),
        minor_override: canChooseMinor && minor !== "auto" ? minor === "minor" : null,
        birth_year: dates.birth.year,
        birth_month: dates.birth.month,
        birth_day: dates.birth.day,
        birth_precision_code: dates.birth.precision,
        death_year: dates.death.year,
        death_month: dates.death.month,
        death_day: dates.death.day,
        death_precision_code: dates.death.precision,
      };
      const language = culturalGroups[culturalGroup];
      const result = await supabase.rpc("save_person", {
        p_family_id: familyId,
        p_person: draft,
        ...(person ? { p_person_id: person.id } : {}),
        p_clan_name: clanName.trim(),
        ...(clanType ? { p_clan_affiliation_type: clanType } : {}),
        p_cultural_label: culturalGroup,
        ...(language ? { p_cultural_language: language } : {}),
      });
      if (result.error) throw result.error;
      return result.data;
    },
    onSuccess: (personId) => onSaved(personId, fullName.trim()),
    onError: () =>
      setError("We couldn't save that person's details. Please check the fields and try again."),
  });
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const born = readDateDraft(birth);
    // Someone living never keeps a date of passing.
    const died = readDateDraft(passedAway ? death : noDate);
    setError(
      born.problem
        ? `Birth date: ${born.problem}`
        : died.problem
          ? `Date of passing: ${died.problem}`
          : "",
    );
    if (!born.date || !died.date) return;
    if (similar.length && !asking) setAskedAboutSimilar(true);
    else mutation.mutate({ birth: born.date, death: died.date });
  };
  return (
    <form onSubmit={submit} className="space-y-4">
      <Field label="Full name" htmlFor="person-name">
        <Input
          id="person-name"
          ref={nameInput}
          autoFocus
          value={fullName}
          onChange={(event) => {
            setFullName(event.target.value);
            setAskedAboutSimilar(false);
          }}
          required
          className="h-12 rounded-xl"
        />
      </Field>
      <div role="status">
        {similar.length > 0 && !asking && (
          <div className="rounded-xl bg-secondary px-4 py-3 text-sm leading-6">
            You may already have this person in your family:
            <SimilarPeople people={similar} />
          </div>
        )}
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Surname" htmlFor="person-surname">
          <Input
            id="person-surname"
            value={surname}
            onChange={(event) => {
              setSurname(event.target.value);
              setAskedAboutSimilar(false);
            }}
            className="h-12 rounded-xl"
          />
        </Field>
        <Field label="Gender" htmlFor="person-gender">
          <select
            id="person-gender"
            value={gender}
            onChange={(event) => setGender(event.target.value)}
            className={controlClass}
          >
            <option value="unspecified">Prefer not to say</option>
            <option value="female">Woman</option>
            <option value="male">Man</option>
            <option value="other">Another identity</option>
          </select>
        </Field>
      </div>
      <ApproximateDatePicker
        id="person-birth"
        label="Birth date"
        value={birth}
        onChange={setBirth}
      />
      <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm">
        <input
          type="checkbox"
          checked={passedAway}
          onChange={(event) => setPassedAway(event.target.checked)}
          className="size-5 accent-primary"
        />
        This person has passed away
      </label>
      {passedAway ? (
        <ApproximateDatePicker
          id="person-death"
          label="Date of passing"
          value={death}
          onChange={setDeath}
        />
      ) : (
        <>
          {death.choice !== "unknown" && (
            <p role="status" className="rounded-xl bg-secondary px-4 py-3 text-sm leading-6">
              Someone living has no date of passing, so the one entered here will not be kept.
            </p>
          )}
          {canChooseMinor ? (
            <fieldset className="min-w-0 space-y-2">
              <legend className="mb-2 text-sm font-medium leading-none">
                Are they under {ageOfMajority}?
              </legend>
              <ChoiceCards
                name="person-minor"
                className="grid-cols-1 min-[420px]:grid-cols-3"
                options={[
                  { value: "auto", label: "Auto" },
                  { value: "minor", label: `Minor (<${ageOfMajority})` },
                  { value: "adult", label: "Adult" },
                ]}
                value={minor}
                onChange={setMinor}
              />
              {minor === "auto" && (
                <p className="text-xs leading-5 text-muted-foreground">
                  {minorByDate
                    ? "Auto counts them as a minor for now, because the birth date does not yet show they are an adult."
                    : "Auto counts them as an adult, going by the birth date."}
                </p>
              )}
            </fieldset>
          ) : (
            <p className="text-sm text-muted-foreground">
              Counted as {minorByDate ? `a minor (under ${ageOfMajority})` : "an adult"}, going by
              the birth date.
            </p>
          )}
        </>
      )}
      <Field label="Birthplace or home village" htmlFor="person-place">
        <Input
          id="person-place"
          value={birthPlace}
          onChange={(event) => setBirthPlace(event.target.value)}
          placeholder="Village, town, province"
          className="h-12 rounded-xl"
        />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Clan name" htmlFor="person-clan">
          <Input
            id="person-clan"
            list="person-clan-names"
            value={clanName}
            onChange={(event) => setClanName(event.target.value)}
            className="h-12 rounded-xl"
          />
          <datalist id="person-clan-names">
            {clanNames.map((name) => (
              <option key={name} value={name} />
            ))}
          </datalist>
        </Field>
        <Field label="How they belong to this clan" htmlFor="person-clan-type">
          <select
            id="person-clan-type"
            value={clanType}
            onChange={(event) => setClanType(event.target.value)}
            disabled={!clanName.trim()}
            className={controlClass}
          >
            <option value="">Not sure or not said</option>
            <ChoiceOptions choices={lookups.clan_affiliation_types} selected={clanType} />
          </select>
        </Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Praise name" htmlFor="person-praise">
          <Input
            id="person-praise"
            value={praiseName}
            onChange={(event) => setPraiseName(event.target.value)}
            className="h-12 rounded-xl"
          />
        </Field>
        <Field label="Cultural group" htmlFor="person-culture">
          <select
            id="person-culture"
            value={culturalGroup}
            onChange={(event) => setCulturalGroup(event.target.value)}
            className={controlClass}
          >
            <option value="">Another group or not said</option>
            {[
              ...new Set([
                ...Object.keys(culturalGroups),
                ...(person?.cultural_label ? [person.cultural_label] : []),
              ]),
            ].map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
        </Field>
      </div>
      <Field label="Their story" htmlFor="person-bio">
        <Textarea
          id="person-bio"
          value={biography}
          onChange={(event) => setBiography(event.target.value)}
          placeholder="A place for what you remember about them."
          className="min-h-24 rounded-xl"
        />
      </Field>
      <FormError message={error} />
      {asking && (
        <div
          ref={similarQuestion}
          tabIndex={-1}
          role="group"
          aria-labelledby="similar-question"
          className="rounded-xl border border-primary/40 bg-secondary px-4 py-3 text-sm leading-6 outline-none"
        >
          <p id="similar-question" className="font-semibold">
            Is {fullName.trim()} someone new?
          </p>
          <p>Your family already has a person with the same or a similar name:</p>
          <SimilarPeople people={similar} />
          <p className="mt-2">Relatives often share a name, so you can add both.</p>
          <Button
            type="button"
            variant="outline"
            className="mt-3 h-11 rounded-xl"
            onClick={() => {
              setAskedAboutSimilar(false);
              nameInput.current?.focus();
            }}
          >
            Go back and check
          </Button>
        </div>
      )}
      <SubmitButton busy={mutation.isPending}>
        {person ? "Save family member" : asking ? "Yes, add as a new person" : "Add family member"}
      </SubmitButton>
    </form>
  );
}

/** Ties the two people chosen above to whichever connection form is showing. */
const CONNECTION_FORM = "connection-form";

type NamedPerson = Pick<Person, "id" | "full_name">;
export type ConnectionKind = "parent" | "child" | "spouse";
type Evidence = { certainty: string; notes: string };
type ConnectionFormProps = {
  familyId: string;
  first: string;
  second: string;
  evidence: Evidence;
  onEvidenceChange: (evidence: Evidence) => void;
  onSaved: () => void;
};

/** The reason a connection was refused, when it is one the family can act on. */
function connectionProblem(reason: unknown) {
  return reason &&
    typeof reason === "object" &&
    "message" in reason &&
    typeof reason.message === "string" &&
    /different|circular ancestry|own ancestor|not saved|already parent|end year/.test(
      reason.message,
    )
    ? reason.message
    : "We couldn't connect those family members. Please try again.";
}

/** Joins two people as parent and child, or as partners. */
export function RelationshipForm({
  familyId,
  people,
  initialFirst,
  initialSecond,
  initialKind,
  initialUnion,
  relationship: existing,
  relationships,
  unions = [],
  onSaved,
}: {
  familyId: string;
  people: NamedPerson[];
  initialFirst?: string;
  initialSecond?: string;
  /** What the first person is to the second. */
  initialKind?: ConnectionKind;
  /** The partnership a new child is offered first. */
  initialUnion?: string;
  relationship?: FamilyLink;
  relationships: FamilyLink[];
  unions?: FamilyUnion[];
  onSaved: () => void;
}) {
  const [first, setFirst] = useState(existing?.person_id ?? initialFirst ?? "");
  const [second, setSecond] = useState(existing?.related_person_id ?? initialSecond ?? "");
  const [relationship, setRelationship] = useState<string>(
    existing?.relationship_type ?? initialKind ?? "parent",
  );
  // Kept here so switching the kind of connection does not lose what was written.
  const [evidence, setEvidence] = useState<Evidence>({
    certainty: existing?.certainty ?? "confirmed",
    notes: existing?.notes ?? "",
  });
  const editingUnion = existing?.table === "unions";
  const shared = {
    familyId,
    first,
    second,
    evidence,
    onEvidenceChange: setEvidence,
    onSaved,
    ...(existing ? { existing } : {}),
  };
  const personPicker = (
    label: string,
    id: string,
    value: string,
    onChange: (id: string) => void,
  ) => (
    <Field label={label} htmlFor={id}>
      <select
        id={id}
        form={CONNECTION_FORM}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        disabled={editingUnion}
        required
        className={controlClass}
      >
        <option value="">Choose a person</option>
        {people.map((person) => (
          <option key={person.id} value={person.id}>
            {person.full_name}
          </option>
        ))}
      </select>
    </Field>
  );
  return (
    <div className="space-y-4">
      {personPicker("First family member", "relative-first", first, setFirst)}
      <Field
        label="How are they connected?"
        htmlFor="relative-type"
        {...(editingUnion
          ? { hint: "To connect different people, remove this link and add a new one." }
          : { hint: "Brothers and sisters appear on their own once they share a parent." })}
      >
        <select
          id="relative-type"
          value={relationship}
          onChange={(event) => setRelationship(event.target.value)}
          className={controlClass}
        >
          {!editingUnion && <option value="parent">Is a parent of</option>}
          {!editingUnion && <option value="child">Is a child of</option>}
          {(!existing || editingUnion) && <option value="spouse">Is a partner of</option>}
        </select>
      </Field>
      {personPicker("Second family member", "relative-second", second, setSecond)}
      {relationship === "spouse" ? (
        <UnionForm {...shared} />
      ) : (
        <ParentLinkForm
          {...shared}
          firstIsParent={relationship === "parent"}
          {...(initialUnion ? { initialUnion } : {})}
          people={people}
          relationships={relationships}
          unions={unions}
        />
      )}
    </div>
  );
}

function CertaintyField({
  evidence,
  onEvidenceChange,
}: Pick<ConnectionFormProps, "evidence" | "onEvidenceChange">) {
  const { data: lookups = noLookups } = useHeritageLookups();
  return (
    <Field label="Certainty" htmlFor="relative-certainty">
      <select
        id="relative-certainty"
        value={evidence.certainty}
        onChange={(event) => onEvidenceChange({ ...evidence, certainty: event.target.value })}
        className={controlClass}
      >
        <ChoiceOptions choices={lookups.certainty_levels} selected={evidence.certainty} />
      </select>
    </Field>
  );
}

function NotesField({
  label,
  evidence,
  onEvidenceChange,
}: { label: string } & Pick<ConnectionFormProps, "evidence" | "onEvidenceChange">) {
  return (
    <Field label={label} htmlFor="relative-notes">
      <Textarea
        id="relative-notes"
        value={evidence.notes}
        onChange={(event) => onEvidenceChange({ ...evidence, notes: event.target.value })}
        className="rounded-xl"
      />
    </Field>
  );
}

/** One direction only: the parent, the child, and how they came to be family. */
function ParentLinkForm({
  familyId,
  first,
  second,
  firstIsParent,
  initialUnion,
  existing,
  people,
  relationships,
  unions,
  evidence,
  onEvidenceChange,
  onSaved,
}: ConnectionFormProps & {
  firstIsParent: boolean;
  initialUnion?: string;
  existing?: FamilyLink;
  people: NamedPerson[];
  relationships: FamilyLink[];
  unions: FamilyUnion[];
}) {
  const [parentage, setParentage] = useState(existing?.subtype || "biological");
  const [chosenUnion, setChosenUnion] = useState(existing?.unionId ?? initialUnion ?? "");
  const [error, setError] = useState("");
  const { data: lookups = noLookups } = useHeritageLookups();
  const [parentId, childId] = firstIsParent ? [first, second] : [second, first];
  const eligibleUnions = unions.filter((union) =>
    union.union_partners.some((partner) => partner.person_id === parentId),
  );
  // Choosing another parent leaves the earlier parent's partnership behind.
  const unionId = eligibleUnions.some((union) => union.id === chosenUnion) ? chosenUnion : "";
  const mutation = useMutation({
    mutationFn: async () => {
      if (!first || !second || first === second)
        throw new Error("Choose two different family members.");
      if (wouldCreateAncestryCycle(parentId, childId, relationships, existing?.id))
        throw new Error(
          "This connection would create circular ancestry. A person cannot be their own ancestor.",
        );
      const draft = {
        family_id: familyId,
        union_id: unionId || null,
        parent_person_id: parentId,
        child_person_id: childId,
        parentage_type_code: parentage,
        certainty_code: evidence.certainty,
        source_notes: evidence.notes.trim(),
      };
      const { data, error: refused } = existing
        ? await supabase
            .from("parent_child_links")
            .update(draft)
            .eq("id", existing.id)
            .eq("family_id", familyId)
            .select("id")
        : await supabase.from("parent_child_links").insert(draft).select("id");
      if (refused?.code === "23505")
        throw new Error(
          "These two are already parent and child. Edit their existing link instead.",
        );
      if (refused) throw refused;
      if (!data?.length)
        throw new Error("This connection was not saved. Please reload and try again.");
    },
    onSuccess: onSaved,
    onError: (reason) => setError(connectionProblem(reason)),
  });
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    mutation.mutate();
  };
  return (
    <form id={CONNECTION_FORM} onSubmit={submit} className="space-y-4">
      <Field label="Kind of parent" htmlFor="relative-subtype">
        <select
          id="relative-subtype"
          value={parentage}
          onChange={(event) => setParentage(event.target.value)}
          className={controlClass}
        >
          <ChoiceOptions choices={lookups.parentage_types} selected={parentage} />
        </select>
      </Field>
      <CertaintyField evidence={evidence} onEvidenceChange={onEvidenceChange} />
      <Field
        label="Parents' partnership (optional)"
        htmlFor="parent-union"
        hint="Choose a saved partnership that includes this parent. No other parent will be added automatically."
      >
        <select
          id="parent-union"
          className={controlClass}
          value={unionId}
          onChange={(event) => setChosenUnion(event.target.value)}
        >
          <option value="">Not linked to a partnership</option>
          {eligibleUnions.map((union) => (
            <option key={union.id} value={union.id}>
              {union.union_partners
                .map(
                  (partner) =>
                    people.find((person) => person.id === partner.person_id)?.full_name ??
                    "Family member",
                )
                .join(" & ")}
              {" · "}
              {labelOf(lookups.union_statuses, union.status_code)}
              {union.start_year ? ` · ${union.start_year}` : ""}
            </option>
          ))}
        </select>
      </Field>
      <NotesField
        label="Source notes (optional)"
        evidence={evidence}
        onEvidenceChange={onEvidenceChange}
      />
      <FormError message={error} />
      <SubmitButton busy={mutation.isPending}>Save family connection</SubmitButton>
    </form>
  );
}

/** A partnership and its two partners, saved together so neither can exist alone. */
export function UnionForm({
  familyId,
  first,
  second,
  existing,
  evidence,
  onEvidenceChange,
  onSaved,
}: ConnectionFormProps & { existing?: FamilyLink }) {
  const [unionType, setUnionType] = useState(existing?.subtype ?? "");
  const [status, setStatus] = useState(existing?.status || "current");
  const [startYear, setStartYear] = useState(existing?.startYear?.toString() ?? "");
  const [endYear, setEndYear] = useState(existing?.endYear?.toString() ?? "");
  const [error, setError] = useState("");
  const { data: lookups = noLookups } = useHeritageLookups();
  const mutation = useMutation({
    mutationFn: async () => {
      if (!first || !second || first === second)
        throw new Error("Choose two different family members.");
      const start = startYear ? Number(startYear) : null;
      const end = endYear ? Number(endYear) : null;
      if (
        [start, end].some(
          (year) => year !== null && (!Number.isInteger(year) || year < 1 || year > 9999),
        ) ||
        (start !== null && end !== null && end < start)
      )
        throw new Error("The end year cannot be before the start year. Use years from 1 to 9999.");
      const { data, error: refused } = await supabase.rpc("save_union", {
        p_family_id: familyId,
        p_first_person_id: first,
        p_second_person_id: second,
        ...(existing ? { p_union_id: existing.id } : {}),
        ...(unionType ? { p_union_type: unionType } : {}),
        p_status: status,
        p_certainty: evidence.certainty,
        p_notes: evidence.notes.trim(),
        ...(start !== null ? { p_start_year: start } : {}),
        ...(end !== null ? { p_end_year: end } : {}),
      });
      if (refused) throw refused;
      if (!data?.length)
        throw new Error("This connection was not saved. Please reload and try again.");
    },
    onSuccess: onSaved,
    onError: (reason) => setError(connectionProblem(reason)),
  });
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    mutation.mutate();
  };
  return (
    <form id={CONNECTION_FORM} onSubmit={submit} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Kind of partnership" htmlFor="relative-union">
          <select
            id="relative-union"
            value={unionType}
            onChange={(event) => setUnionType(event.target.value)}
            className={controlClass}
          >
            <option value="">Not sure or not said</option>
            <ChoiceOptions choices={lookups.union_types} selected={unionType} />
          </select>
        </Field>
        <Field label="Status" htmlFor="relative-status">
          <select
            id="relative-status"
            value={status}
            onChange={(event) => setStatus(event.target.value)}
            className={controlClass}
          >
            <ChoiceOptions choices={lookups.union_statuses} selected={status} />
          </select>
        </Field>
      </div>
      <CertaintyField evidence={evidence} onEvidenceChange={onEvidenceChange} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Start year (optional)" htmlFor="union-start-year">
          <Input
            id="union-start-year"
            type="number"
            min={1}
            max={9999}
            step={1}
            value={startYear}
            onChange={(event) => setStartYear(event.target.value)}
          />
        </Field>
        <Field label="End year (optional)" htmlFor="union-end-year">
          <Input
            id="union-end-year"
            type="number"
            min={1}
            max={9999}
            step={1}
            value={endYear}
            onChange={(event) => setEndYear(event.target.value)}
          />
        </Field>
      </div>
      <NotesField
        label="Connection notes"
        evidence={evidence}
        onEvidenceChange={onEvidenceChange}
      />
      <FormError message={error} />
      <SubmitButton busy={mutation.isPending}>Save family connection</SubmitButton>
    </form>
  );
}

export function ClanForm({
  familyId,
  clan,
  onSaved,
}: {
  familyId: string;
  clan?: Clan;
  onSaved: () => void;
}) {
  const [name, setName] = useState(clan?.clan_name ?? "");
  const [description, setDescription] = useState(clan?.origin_story ?? "");
  const [language, setLanguage] = useState(clan?.language_code ?? "");
  const { data: lookups = noLookups } = useHeritageLookups();
  const [error, setError] = useState("");
  const mutation = useMutation({
    mutationFn: async () => {
      const result = clan
        ? await supabase
            .from("clan_profiles")
            .update({
              clan_name: name.trim(),
              origin_story: description.trim(),
              language_code: language || null,
            })
            .eq("id", clan.id)
        : await supabase.from("clan_profiles").insert({
            family_id: familyId,
            clan_name: name.trim(),
            origin_story: description.trim(),
            language_code: language || null,
          });
      if (result.error) throw result.error;
      return true;
    },
    onSuccess: onSaved,
    onError: () => setError("We couldn't save the clan details yet. Please try again."),
  });
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    mutation.mutate();
  };
  return (
    <form onSubmit={submit} className="space-y-4">
      <Field label="Clan name" htmlFor="clan-name">
        <Input
          id="clan-name"
          autoFocus
          value={name}
          onChange={(event) => setName(event.target.value)}
          required
          className="h-12 rounded-xl"
        />
      </Field>
      <Field label="Language" htmlFor="clan-language">
        <select
          id="clan-language"
          value={language}
          onChange={(event) => setLanguage(event.target.value)}
          className={controlClass}
        >
          <option value="">Not said</option>
          <ChoiceOptions choices={lookups.languages} selected={language} />
        </select>
      </Field>
      <Field label="What would you like your relatives to know?" htmlFor="clan-story">
        <Textarea
          id="clan-story"
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          placeholder="Keep to what your family knows and wishes to share."
          className="min-h-32 rounded-xl"
        />
      </Field>
      <FormError message={error} />
      <SubmitButton busy={mutation.isPending}>Save clan details</SubmitButton>
    </form>
  );
}

export function PraiseForm({
  familyId,
  userId,
  people,
  onSaved,
}: {
  familyId: string;
  userId: string;
  people: Person[];
  onSaved: () => void;
}) {
  const [title, setTitle] = useState("");
  const [type, setType] = useState("clan_praises");
  const [content, setContent] = useState("");
  const [personId, setPersonId] = useState("none");
  const [error, setError] = useState("");
  const mutation = useMutation({
    mutationFn: async () => {
      const { error: saveError } = await supabase.from("praise_poetry").insert({
        family_id: familyId,
        created_by: userId,
        title: title.trim(),
        poetry_type: type,
        vernacular_text: content.trim(),
        reciter_person_id: personId === "none" ? null : personId,
      });
      if (saveError) throw saveError;
      return true;
    },
    onSuccess: onSaved,
    onError: () => setError("We couldn't save these words just yet. Please try again."),
  });
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    mutation.mutate();
  };
  return (
    <form onSubmit={submit} className="space-y-4">
      <Field label="A name for these words" htmlFor="poetry-title">
        <Input
          id="poetry-title"
          autoFocus
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          placeholder="For example, Praise of the Mokoena"
          required
          className="h-12 rounded-xl"
        />
      </Field>
      <Field label="Tradition" htmlFor="poetry-type">
        <select
          id="poetry-type"
          value={type}
          onChange={(event) => setType(event.target.value)}
          className={controlClass}
        >
          <option value="dithoko">Dithoko</option>
          <option value="izithakazelo">Izithakazelo</option>
          <option value="clan_praises">Clan praises</option>
          <option value="family_motto">Family motto</option>
        </select>
      </Field>
      <Field label="Recited or passed on by (optional)" htmlFor="poetry-person">
        <select
          id="poetry-person"
          value={personId}
          onChange={(event) => setPersonId(event.target.value)}
          className={controlClass}
        >
          <option value="none">Shared by our family</option>
          {people.map((person) => (
            <option key={person.id} value={person.id}>
              {person.full_name}
            </option>
          ))}
        </select>
      </Field>
      <Field
        label="Your family’s words"
        htmlFor="poetry-content"
        hint="Keep each line as it is remembered. Separate verses with a blank line."
      >
        <Textarea
          id="poetry-content"
          value={content}
          onChange={(event) => setContent(event.target.value)}
          required
          className="min-h-40 rounded-xl font-serif leading-7"
        />
      </Field>
      <FormError message={error} />
      <SubmitButton busy={mutation.isPending}>Keep these words</SubmitButton>
    </form>
  );
}

export function TimelineForm({
  familyId,
  people,
  onSaved,
}: {
  familyId: string;
  people: Person[];
  onSaved: () => void;
}) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [type, setType] = useState("milestone");
  const [when, setWhen] = useState({ ...noDate, choice: "exact" as DateChoice });
  const [location, setLocation] = useState("");
  const [personIds, setPersonIds] = useState<string[]>([]);
  const [error, setError] = useState("");
  const mutation = useMutation({
    mutationFn: async (date: HeritageDate) => {
      const { error: saveError } = await supabase.rpc("save_timeline_event", {
        p_family_id: familyId,
        p_title: title.trim(),
        p_event_type: type,
        ...eventDateInput(date),
        p_description: description.trim(),
        p_location: location.trim(),
        p_person_ids: personIds,
      });
      if (saveError) throw saveError;
      return true;
    },
    onSuccess: onSaved,
    onError: () => setError("We couldn't add that memory to the timeline yet."),
  });
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const { date, problem } = readDateDraft(when);
    setError(problem ? `When it happened: ${problem}` : "");
    if (date) mutation.mutate(date);
  };
  return (
    <form onSubmit={submit} className="space-y-4">
      <Field label="What happened?" htmlFor="event-title">
        <Input
          id="event-title"
          autoFocus
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          required
          className="h-12 rounded-xl"
        />
      </Field>
      <Field label="Kind of family memory" htmlFor="event-type">
        <select
          id="event-type"
          value={type}
          onChange={(event) => setType(event.target.value)}
          className={controlClass}
        >
          <option value="milestone">Family milestone</option>
          <option value="marriage">Marriage</option>
          <option value="relocation">A move or new home</option>
        </select>
      </Field>
      <ApproximateDatePicker id="event-date" label="When" value={when} onChange={setWhen} />
      <Field label="Where" htmlFor="event-place">
        <Input
          id="event-place"
          value={location}
          onChange={(event) => setLocation(event.target.value)}
          className="h-12 rounded-xl"
        />
      </Field>
      <PeoplePicker
        id="event-people"
        label="Who was part of it? (optional)"
        hint="Leave this empty if it belongs to the wider family."
        people={people}
        chosen={personIds}
        onChange={setPersonIds}
      />
      <Field label="What should be remembered?" htmlFor="event-description">
        <Textarea
          id="event-description"
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          className="min-h-24 rounded-xl"
        />
      </Field>
      <FormError message={error} />
      <SubmitButton busy={mutation.isPending}>Add to the timeline</SubmitButton>
    </form>
  );
}

export function AlbumForm({
  familyId,
  userId,
  onSaved,
}: {
  familyId: string;
  userId: string;
  onSaved: () => void;
}) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [error, setError] = useState("");
  const mutation = useMutation({
    mutationFn: async () => {
      const { error: saveError } = await supabase.from("albums").insert({
        family_id: familyId,
        created_by: userId,
        title: title.trim(),
        description: description.trim(),
      });
      if (saveError) throw saveError;
      return true;
    },
    onSuccess: onSaved,
    onError: () => setError("We couldn't create that album yet."),
  });
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    mutation.mutate();
  };
  return (
    <form onSubmit={submit} className="space-y-4">
      <Field label="Album name" htmlFor="album-title">
        <Input
          id="album-title"
          autoFocus
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          placeholder="A gathering, a season, a place…"
          required
          className="h-12 rounded-xl"
        />
      </Field>
      <Field label="A little about this album" htmlFor="album-note">
        <Textarea
          id="album-note"
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          className="min-h-24 rounded-xl"
        />
      </Field>
      <FormError message={error} />
      <SubmitButton busy={mutation.isPending}>Create album</SubmitButton>
    </form>
  );
}

export function InviteForm({
  familyId,
  userId,
  onCreated,
}: {
  familyId: string;
  userId: string;
  onCreated: (token: string) => void;
}) {
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("viewer");
  const [error, setError] = useState("");
  const mutation = useMutation({
    mutationFn: async () => {
      const { data, error: saveError } = await supabase
        .from("family_invites")
        .insert({
          family_id: familyId,
          created_by: userId,
          role,
          invited_email: email.trim() ? email.trim().toLowerCase() : null,
        })
        .select("token")
        .single();
      if (saveError) throw saveError;
      return data.token;
    },
    onSuccess: onCreated,
    onError: () =>
      setError("Only the family Owner can invite relatives. Check your role and try again."),
  });
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    mutation.mutate();
  };
  return (
    <form onSubmit={submit} className="space-y-4">
      <Field
        label="Their email address (optional)"
        htmlFor="invite-email"
        hint="If you add an email, only that address can accept this invitation."
      >
        <Input
          id="invite-email"
          type="email"
          autoComplete="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          placeholder="relative@example.com"
          className="h-12 rounded-xl"
        />
      </Field>
      <Field label="Their role" htmlFor="invite-role">
        <select
          id="invite-role"
          value={role}
          onChange={(event) => setRole(event.target.value)}
          className={controlClass}
        >
          <option value="viewer">Viewer — can see family stories</option>
          <option value="editor">Editor — can add and update stories</option>
        </select>
      </Field>
      <p className="text-xs leading-5 text-muted-foreground">
        The invitation is private and expires after 14 days.
      </p>
      <FormError message={error} />
      <SubmitButton busy={mutation.isPending}>Create invitation link</SubmitButton>
    </form>
  );
}

// Shown at most 72 pixels wide, so this stays sharp on every phone.
const PROFILE_PHOTO_EDGE = 400;

export function ProfileForm({ profile, onSaved }: { profile: Profile; onSaved: () => void }) {
  const [displayName, setDisplayName] = useState(profile.display_name);
  const [photo, setPhoto] = useState<File | null>(null);
  const [error, setError] = useState("");
  const mutation = useMutation({
    mutationFn: async () => {
      const save = async (photoPath?: string) => {
        const { error: saveError } = await supabase
          .from("profiles")
          .update({
            display_name: displayName.trim(),
            ...(photoPath ? { avatar_storage_path: photoPath } : {}),
          })
          .eq("id", profile.id)
          .select("id")
          .single();
        if (saveError) throw saveError;
      };
      if (photo)
        await savePortrait({
          folder: `profiles/${profile.id}`,
          file: photo,
          longestEdge: PROFILE_PHOTO_EDGE,
          previousPath: profile.avatar_storage_path,
          save,
        });
      else await save();
      return true;
    },
    onSuccess: onSaved,
    onError: (reason) =>
      setError(
        reason instanceof PhotoProblem
          ? reason.message
          : "We couldn't save your profile yet. Please try again.",
      ),
  });
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    mutation.mutate();
  };
  return (
    <form onSubmit={submit} className="space-y-4">
      <Field label="The name your family sees" htmlFor="profile-name">
        <Input
          id="profile-name"
          autoFocus
          value={displayName}
          onChange={(event) => setDisplayName(event.target.value)}
          required
          className="h-12 rounded-xl"
        />
      </Field>
      <Field
        label="Profile photo (optional)"
        htmlFor="profile-photo"
        hint="JPG, PNG or WebP. Large photos are made smaller for you."
      >
        <Input
          id="profile-photo"
          type="file"
          accept="image/*"
          onChange={(event) => setPhoto(event.currentTarget.files?.[0] ?? null)}
          className="h-auto rounded-xl py-2.5 file:mr-3 file:rounded-md file:border-0 file:bg-secondary file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-secondary-foreground"
        />
      </Field>
      <p className="text-xs leading-5 text-muted-foreground">
        Only people in families you share can see your name and photo.
      </p>
      <FormError message={error} />
      <SubmitButton busy={mutation.isPending}>Save my profile</SubmitButton>
    </form>
  );
}

function memoryKind(file: File) {
  const mime = file.type.toLowerCase();
  const extension = file.name.split(".").pop()?.toLowerCase() ?? "";
  if (mime.startsWith("image/")) return "photo";
  return mime.startsWith("audio/") ||
    ["mp3", "wav", "m4a", "aac", "ogg", "webm"].includes(extension)
    ? "audio"
    : "document";
}

export function MemoryUploadForm({
  familyId,
  people,
  albums,
  files,
  onSaved,
}: {
  familyId: string;
  people: Person[];
  albums: Database["public"]["Tables"]["albums"]["Row"][];
  files: File[];
  onSaved: (result: UploadResult) => void;
}) {
  const [caption, setCaption] = useState("");
  const [personIds, setPersonIds] = useState<string[]>([]);
  const [storytellerId, setStorytellerId] = useState("");
  const [albumId, setAlbumId] = useState("none");
  const recordings = files.filter((file) => memoryKind(file) === "audio").length;
  const [when, setWhen] = useState(noDate);
  const [error, setError] = useState("");
  const mutation = useMutation({
    mutationFn: async (date: HeritageDate) => {
      let added = 0;
      let skipped = 0;
      for (const file of files) {
        if (file.size > MAX_UPLOAD_BYTES) {
          skipped += 1;
          continue;
        }
        const mime = file.type.toLowerCase();
        const extension = file.name.split(".").pop()?.toLowerCase() ?? "";
        const kind = memoryKind(file);
        const contentType =
          mime ||
          (extension === "pdf"
            ? "application/pdf"
            : extension === "doc"
              ? "application/msword"
              : extension === "docx"
                ? "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                : "application/octet-stream");
        const title = file.name.replace(/\.[^.]+$/, "");
        try {
          const [stored, thumb] =
            kind === "photo"
              ? await photoFiles(familyId, file, WEB_EDGE, THUMB_EDGE)
              : [originalFile(familyId, file, contentType)];
          await uploadAndSave(thumb ? [stored, thumb] : [stored], async () => {
            // The file's record, its tags and a recording's oral history entry are saved together.
            const { error: saveError } = await supabase.rpc("save_memory", {
              p_family_id: familyId,
              p_media_type: kind,
              p_storage_path: stored.path,
              ...(thumb ? { p_thumb_storage_path: thumb.path } : {}),
              p_title: title,
              p_mime_type: stored.contentType,
              p_file_size_bytes: stored.body.size,
              p_caption: caption.trim(),
              p_person_ids: personIds,
              ...(kind === "audio" && storytellerId
                ? { p_storyteller_person_id: storytellerId }
                : {}),
              ...(albumId === "none" ? {} : { p_album_id: albumId }),
              ...eventDateInput(date),
            });
            if (saveError) throw saveError;
          });
        } catch {
          skipped += 1;
          continue;
        }
        added += 1;
      }
      return { added, skipped };
    },
    onSuccess: onSaved,
    onError: () =>
      setError("We couldn't add these memories yet. Check your connection and try again."),
  });
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const { date, problem } = readDateDraft(when);
    setError(problem ? `Recording or memory date: ${problem}` : "");
    if (date) mutation.mutate(date);
  };
  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="rounded-xl bg-secondary/60 p-4">
        <p className="text-sm font-semibold">
          {files.length} {files.length === 1 ? "file" : "files"} selected
        </p>
        <p className="mt-1 wrap-anywhere text-xs text-muted-foreground">
          {files.map((file) => file.name).join(" · ")}
        </p>
      </div>
      <Field label="Caption or memory note" htmlFor="memory-caption">
        <Textarea
          id="memory-caption"
          autoFocus
          value={caption}
          onChange={(event) => setCaption(event.target.value)}
          placeholder="Who is in this picture? What should be remembered?"
          className="min-h-24 rounded-xl"
        />
      </Field>
      <ApproximateDatePicker
        id="memory-date"
        label="Recording or memory date"
        value={when}
        onChange={setWhen}
      />
      {recordings > 0 && (
        <Field
          label={
            recordings === 1 ? "Who tells the story in the recording?" : "Who tells the stories?"
          }
          htmlFor="memory-storyteller"
          hint="The person speaking. Tag the people they talk about below."
        >
          <select
            id="memory-storyteller"
            value={storytellerId}
            onChange={(event) => setStorytellerId(event.target.value)}
            className={controlClass}
          >
            <option value="">Not sure or not in the family tree</option>
            {people.map((person) => (
              <option key={person.id} value={person.id}>
                {person.full_name}
              </option>
            ))}
          </select>
        </Field>
      )}
      <PeoplePicker
        id="memory-people"
        label={
          recordings === files.length
            ? "Who is mentioned? (optional)"
            : recordings
              ? "Who is pictured or mentioned? (optional)"
              : "Who is in these memories? (optional)"
        }
        {...(files.length > 1
          ? { hint: `Everyone you tick is tagged on all ${files.length} files.` }
          : {})}
        people={people}
        chosen={personIds}
        onChange={setPersonIds}
      />
      <Field label="Add to an album" htmlFor="memory-album">
        <select
          id="memory-album"
          value={albumId}
          onChange={(event) => setAlbumId(event.target.value)}
          className={controlClass}
        >
          <option value="none">Family memories</option>
          {albums.map((album) => (
            <option key={album.id} value={album.id}>
              {album.title}
            </option>
          ))}
        </select>
      </Field>
      <p className="text-xs leading-5 text-muted-foreground">
        Private file storage · up to 100 MB per item. Large photos are made smaller before they are
        saved, so keep your own copy of the originals.
      </p>
      <FormError message={error} />
      <SubmitButton busy={mutation.isPending}>Save family memories</SubmitButton>
    </form>
  );
}
