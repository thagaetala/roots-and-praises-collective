import { getPersonDisplayName, getPersonGivenNames } from "@/lib/heritage-data";
import { useMutation } from "@tanstack/react-query";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { ApproximateDatePicker, ChoiceCards } from "@/components/approximate-date-picker";
import {
  ChoiceOptions,
  controlClass,
  Field,
  FormError,
  SubmitButton,
} from "@/components/form-fields";
import {
  ClanLinksField,
  CulturalIdentitiesField,
  SurnameVariantsField,
} from "@/components/identity-fields";
import { noHistoryDetails, OralHistoryFields } from "@/components/oral-history-form";
import { PeoplePicker } from "@/components/people-picker";
import { useWhoIsWho } from "@/components/who-is-who";
import { unclaimedPeople } from "@/lib/person-search";
import { PersonSearchPicker } from "@/components/person-search-picker";
import type { FamilyWorkspace } from "@/hooks/use-family-workspace";
import { PhotoSavings } from "@/components/photo-savings";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { VoiceRecorder } from "@/components/voice-recorder";
import type { Database } from "@/integrations/supabase/types";
import { supabase } from "@/integrations/supabase/client";
import { labelOf, noLookups, useHeritageLookups } from "@/hooks/use-heritage-lookups";
import { useVoiceRecorder } from "@/hooks/use-voice-recorder";
import {
  COVER_EDGES,
  MAX_UPLOAD_BYTES,
  MEMORY_EDGES,
  memoryKind,
  originalFile,
  photoFiles,
  PhotoProblem,
  savePortrait,
  storedType,
  uploadAndSave,
  type PhotoEdges,
} from "@/lib/heritage-files";
import {
  addSurnameVariants,
  birthOf,
  clanNamesOf,
  deathOf,
  describeLifeDates,
  findSimilarPeople,
  toWhatsAppUrl,
  formatHeritageDate,
  isMinor,
  noDate,
  readDateDraft,
  toDateDraft,
  describeChoice,
  wouldCreateAncestryCycle,
  type Clan,
  type DateChoice,
  type FamilyLink,
  type FamilyUnion,
  type HeritageDate,
  type Person,
} from "@/lib/heritage-data";
import { addTypedCulture, readClanLinks, toClanLinks } from "@/lib/identity-drafts";

type Profile = Database["public"]["Tables"]["profiles"]["Row"];
type PersonDraft = Partial<Database["public"]["Tables"]["persons"]["Insert"]>;
type UploadResult = { added: number; skipped: number };

/** The parts of a date as the timeline and memory saving functions take them. */
const eventDateInput = (date: HeritageDate) => ({
  ...(date.year === null ? {} : { p_event_year: date.year }),
  ...(date.month === null ? {} : { p_event_month: date.month }),
  ...(date.day === null ? {} : { p_event_day: date.day }),
  p_date_precision: date.precision,
});

/** Saves a new family's cover photo. Returns what went wrong, or null once it is saved. */
async function saveCover(familyId: string, file: File): Promise<string | null> {
  if (!file.type.startsWith("image/")) return "The file you chose is not a photo.";
  if (file.size > MAX_UPLOAD_BYTES) return "The photo you chose is larger than 100 MB.";
  try {
    const [cover] = await photoFiles(familyId, file, COVER_EDGES);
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
  isAdditionalFamily = false,
  existingSelfPerson = null,
  onCreated,
}: {
  profileName: string;
  isAdditionalFamily?: boolean;
  existingSelfPerson?: Person | null;
  onCreated: (familyId: string) => Promise<void>;
}) {
  const [starter, setStarter] = useState<"skip" | "copy" | "manual">(
    isAdditionalFamily ? "skip" : "manual",
  );
  const [selfSurname, setSelfSurname] = useState("");
  const [phone, setPhone] = useState("");
  const [clan, setClan] = useState("");
  const [surname, setSurname] = useState("");
  const [motto, setMotto] = useState("");
  const [description, setDescription] = useState("");
  const [fullName, setFullName] = useState(profileName);
  const [birth, setBirth] = useState(noDate);
  const [birthPlace, setBirthPlace] = useState("");
  const [country, setCountry] = useState("ZA");
  const [coverFiles, setCoverFiles] = useState<File[]>([]);
  const [coverFile] = coverFiles;
  const { data: lookups = noLookups } = useHeritageLookups();
  const [error, setError] = useState("");
  const mutation = useMutation({
    mutationFn: async (birthDate: HeritageDate) => {
      const { data: familyId, error: createError } = await supabase.rpc("create_family_space", {
        p_surname: surname.trim(),
        p_motto: motto.trim(),
        p_description: description.trim(),
        p_self_name:
          starter === "skip"
            ? ""
            : getPersonGivenNames({
                full_name: fullName,
                surname: isAdditionalFamily ? selfSurname : surname,
                married_surname:
                  starter === "copy" ? (existingSelfPerson?.married_surname ?? "") : "",
              }),
        ...(isAdditionalFamily
          ? {
              p_create_self: starter !== "skip",
              p_self_details:
                starter === "skip"
                  ? {}
                  : {
                      surname: selfSurname.trim() || surname.trim(),
                      phone_number: phone.trim(),
                      clan_name: clan.trim(),
                      ...(starter === "copy" && existingSelfPerson
                        ? {
                            married_surname: existingSelfPerson.married_surname ?? "",
                            gender: existingSelfPerson.gender,
                            minor_override: existingSelfPerson.minor_override,
                          }
                        : {}),
                    },
            }
          : {}),
        ...(birthDate.year === null ? {} : { p_birth_year: birthDate.year }),
        ...(birthDate.month === null ? {} : { p_birth_month: birthDate.month }),
        ...(birthDate.day === null ? {} : { p_birth_day: birthDate.day }),
        p_birth_precision: birthDate.precision,
        p_birth_place: starter === "skip" ? "" : birthPlace.trim(),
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
    const { date, problem } = readDateDraft(starter === "skip" ? noDate : birth);
    setError(problem ? `Your birth date: ${problem}` : "");
    if (starter !== "skip" && phone.trim() && !toWhatsAppUrl(phone)) {
      setError("Please enter a full cellphone number, including its area or country code.");
      return;
    }
    if (date) mutation.mutate(date);
  };
  const chooseStarter = (choice: "skip" | "copy" | "manual") => {
    setStarter(choice);
    setError("");
    if (choice === "copy" && existingSelfPerson) {
      setFullName(getPersonGivenNames(existingSelfPerson));
      setSelfSurname(existingSelfPerson.surname);
      setBirth(toDateDraft(birthOf(existingSelfPerson)));
      setBirthPlace(existingSelfPerson.birth_place);
      setPhone(existingSelfPerson.phone_number ?? "");
      setClan(existingSelfPerson.clans[0]?.clan_name ?? "");
    }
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
      {isAdditionalFamily && (
        <fieldset className="min-w-0 space-y-2">
          <legend className="mb-2 text-sm font-medium">Your place in this family</legend>
          <ChoiceCards
            name="family-starter"
            value={starter}
            onChange={chooseStarter}
            className="grid-cols-[minmax(0,1fr)]"
            options={[
              { value: "skip", label: "Skip for now" },
              ...(existingSelfPerson?.is_living
                ? [{ value: "copy" as const, label: "Copy my details" }]
                : []),
              { value: "manual", label: "Enter manually" },
            ]}
          />
          <p className="text-sm text-muted-foreground">
            {starter === "skip"
              ? "Best if you're importing a tree or setting this up for someone else. You can add yourself later."
              : starter === "copy"
                ? "Your linked profile is copied into this new family only. Your original profile stays unchanged."
                : "Add yourself as the first person on this tree."}
          </p>
        </fieldset>
      )}
      {starter !== "skip" && (
        <>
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
          {isAdditionalFamily && (
            <>
              <Field label="Your birth surname" htmlFor="family-self-surname">
                <Input
                  id="family-self-surname"
                  value={selfSurname}
                  onChange={(event) => setSelfSurname(event.target.value)}
                  placeholder="Defaults to the family surname"
                  className="h-12 rounded-xl"
                />
              </Field>
              <Field label="Your clan (optional)" htmlFor="family-self-clan">
                <Input
                  id="family-self-clan"
                  value={clan}
                  onChange={(event) => setClan(event.target.value)}
                  className="h-12 rounded-xl"
                />
              </Field>
              <Field
                label="Cellphone / WhatsApp number (optional)"
                htmlFor="family-self-phone"
                hint="Kept private to your family collaborators (never sent to AI). Only add living adults' numbers with their permission, and avoid adding numbers for children under 18."
              >
                <Input
                  id="family-self-phone"
                  type="tel"
                  value={phone}
                  onChange={(event) => setPhone(event.target.value)}
                  placeholder="+27 71 000 0000 or 071 000 0000"
                  className="h-12 rounded-xl"
                />
              </Field>
            </>
          )}
        </>
      )}
      {(!isAdditionalFamily || starter !== "skip") && (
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
      )}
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
          onChange={(event) => setCoverFiles(Array.from(event.currentTarget.files ?? []))}
          className="h-auto rounded-xl py-2.5 file:mr-3 file:rounded-md file:border-0 file:bg-secondary file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-secondary-foreground"
        />
        <PhotoSavings files={coverFiles} edges={COVER_EDGES} />
      </Field>
      <FormError message={error} />
      <SubmitButton busy={mutation.isPending}>Create our family space</SubmitButton>
    </form>
  );
}

type MinorAnswer = "auto" | "minor" | "adult";

/** Names someone in the family who may be the person being added. Nothing is ever merged. */
function SimilarPeople({ people }: { people: Person[] }) {
  const hints = useWhoIsWho();
  return (
    <ul className="mt-2 space-y-1">
      {people.slice(0, 3).map((person) => (
        <li key={person.id}>
          <span className="font-semibold">{getPersonDisplayName(person)}</span>
          {[
            describeLifeDates(person),
            hints.get(person.id),
            clanNamesOf(person),
            person.birth_place,
          ]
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
  clans,
  onSaved,
}: {
  familyId: string;
  familyCountry: string;
  people: Person[];
  person?: Person;
  clans: Clan[];
  onSaved: (personId: string, fullName: string) => void;
}) {
  const [fullName, setFullName] = useState(person ? getPersonGivenNames(person) : "");
  const [surname, setSurname] = useState(person?.surname ?? "");
  const [marriedSurname, setMarriedSurname] = useState(person?.married_surname ?? "");
  const [gender, setGender] = useState(person?.gender ?? "unspecified");
  const [birth, setBirth] = useState(person ? toDateDraft(birthOf(person)) : noDate);
  const [passedAway, setPassedAway] = useState(person ? !person.is_living : false);
  const [death, setDeath] = useState(person ? toDateDraft(deathOf(person)) : noDate);
  const [minor, setMinor] = useState<MinorAnswer>(
    person?.minor_override == null ? "auto" : person.minor_override ? "minor" : "adult",
  );
  const [phone, setPhone] = useState(person?.phone_number ?? "");
  const [birthPlace, setBirthPlace] = useState(person?.birth_place ?? "");
  const [biography, setBiography] = useState(person?.biography ?? "");
  const [clanLinks, setClanLinks] = useState(() => toClanLinks(person?.clans ?? []));
  const [praiseName, setPraiseName] = useState(person?.praise_name ?? "");
  const [cultures, setCultures] = useState(person?.cultures ?? []);
  const [typedCulture, setTypedCulture] = useState("");
  const { data: lookups = noLookups } = useHeritageLookups();
  const [error, setError] = useState("");
  const [askedAboutSimilar, setAskedAboutSimilar] = useState(false);
  const nameInput = useRef<HTMLInputElement>(null);
  const similarQuestion = useRef<HTMLDivElement>(null);
  // What is saved, whatever surnames were typed after the given names.
  const givenNames = getPersonGivenNames({
    full_name: fullName,
    surname,
    married_surname: marriedSurname,
  });
  const shownName = getPersonDisplayName({ full_name: givenNames, surname });
  const similar = person ? [] : findSimilarPeople({ full_name: givenNames, surname }, people);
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
        full_name: givenNames,
        married_surname: marriedSurname.trim(),
        surname: surname.trim(),
        gender,
        is_living: !passedAway,
        birth_place: birthPlace.trim(),
        biography: biography.trim(),
        praise_name: praiseName.trim(),
        phone_number: passedAway ? "" : phone.trim(),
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
      const result = await supabase.rpc("save_person", {
        p_family_id: familyId,
        p_person: draft,
        ...(person ? { p_person_id: person.id } : {}),
        p_clans: readClanLinks(clanLinks),
        p_cultures: addTypedCulture(cultures, typedCulture),
      });
      if (result.error) throw result.error;
      return result.data;
    },
    onSuccess: (personId) => onSaved(personId, shownName),
    onError: () =>
      setError("We couldn't save that person's details. Please check the fields and try again."),
  });
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const born = readDateDraft(birth);
    // Someone living never keeps a date of passing.
    const died = readDateDraft(passedAway ? death : noDate);
    const badPhone = !passedAway && phone.trim() !== "" && !toWhatsAppUrl(phone);
    setError(
      born.problem
        ? `Birth date: ${born.problem}`
        : died.problem
          ? `Date of passing: ${died.problem}`
          : badPhone
            ? "Check the cellphone number. Write it as 071 000 0000, or start with + and the country code."
            : "",
    );
    if (!born.date || !died.date || badPhone) return;
    if (similar.length && !asking) setAskedAboutSimilar(true);
    else mutation.mutate({ birth: born.date, death: died.date });
  };
  return (
    <form onSubmit={submit} className="space-y-4">
      <Field label="First & middle name(s)" htmlFor="person-name">
        <Input
          placeholder="e.g. Piet Motsake or Jane Meja"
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
        <Field
          label="Birth / Maiden surname"
          htmlFor="person-surname"
          hint="Family surname at birth"
        >
          <Input
            placeholder="e.g. Thobejane or Mabulana"
            id="person-surname"
            value={surname}
            onChange={(event) => {
              setSurname(event.target.value);
              setAskedAboutSimilar(false);
            }}
            className="h-12 rounded-xl"
          />
        </Field>
        <Field
          label="Married surname (optional)"
          htmlFor="person-married-surname"
          hint="Only if surname changed after marriage"
        >
          <Input
            id="person-married-surname"
            value={marriedSurname}
            onChange={(event) => setMarriedSurname(event.target.value)}
            placeholder="e.g. Thobejane"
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
      <p className="text-xs leading-5 text-muted-foreground" aria-live="polite">
        Shown on tree as: {shownName}
        {marriedSurname.trim() && ` (also searchable as ${marriedSurname.trim()})`}
      </p>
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
      {passedAway ? (
        person?.phone_number && (
          <p role="status" className="rounded-xl bg-secondary px-4 py-3 text-sm leading-6">
            Their saved cellphone number will be removed when you save.
          </p>
        )
      ) : (
        <Field
          label="Cellphone / WhatsApp number (optional)"
          htmlFor="person-phone"
          hint="Kept private to your family collaborators (never sent to AI). Only add living adults' numbers with their permission, and avoid adding numbers for children under 18."
        >
          <Input
            id="person-phone"
            type="tel"
            // The browser would otherwise offer the number of whoever is filling this in.
            autoComplete="off"
            value={phone}
            onChange={(event) => setPhone(event.target.value)}
            placeholder="+27 71 000 0000 or 071 000 0000"
            className="h-12 rounded-xl"
          />
        </Field>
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
      <ClanLinksField
        clans={clans}
        links={clanLinks}
        types={lookups.clan_affiliation_types}
        onChange={setClanLinks}
      />
      <Field label="Praise name" htmlFor="person-praise">
        <Input
          id="person-praise"
          value={praiseName}
          onChange={(event) => setPraiseName(event.target.value)}
          className="h-12 rounded-xl"
        />
      </Field>
      <CulturalIdentitiesField
        cultures={cultures}
        typed={typedCulture}
        languages={lookups.languages}
        onCulturesChange={setCultures}
        onTypedChange={setTypedCulture}
      />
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

type NamedPerson = Pick<Person, "id" | "full_name"> & Partial<Person>;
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
  const hints = useWhoIsWho();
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
            {describeChoice(person, hints.get(person.id))}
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
      if (wouldCreateAncestryCycle(parentId, childId, relationships, existing?.id)) {
        const nameOf = (id: string) =>
          getPersonDisplayName(
            people.find((person) => person.id === id) ?? { full_name: "Family member" },
          ) ?? "That relative";
        throw new Error(
          `${nameOf(childId)} is already a parent, grandparent or older ancestor of ${nameOf(parentId)}, so saving this would make them their own ancestor. Names often repeat in a family: check that you chose the right person.`,
        );
      }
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
                    getPersonDisplayName(
                      people.find((person) => person.id === partner.person_id) ?? {
                        full_name: "Family member",
                      },
                    ) ?? "Family member",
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

const southAfricanProvinces = [
  "Eastern Cape",
  "Free State",
  "Gauteng",
  "KwaZulu-Natal",
  "Limpopo",
  "Mpumalanga",
  "North West",
  "Northern Cape",
  "Western Cape",
];

export function ClanForm({
  familyId,
  clan,
  onSaved,
}: {
  familyId: string;
  clan?: Clan;
  onSaved: () => void;
}) {
  const [details, setDetails] = useState({
    clan_name: clan?.clan_name ?? "",
    clan_branch: clan?.clan_branch ?? "",
    totem: clan?.totem ?? "",
    ancestral_village: clan?.ancestral_village ?? "",
    province: clan?.province ?? "",
    traditional_leadership: clan?.traditional_leadership ?? "",
    origin_story: clan?.origin_story ?? "",
  });
  const [variants, setVariants] = useState(clan?.surname_variants ?? []);
  const [typedVariant, setTypedVariant] = useState("");
  const [language, setLanguage] = useState(clan?.language_code ?? "");
  const { data: lookups = noLookups } = useHeritageLookups();
  const [error, setError] = useState("");
  const mutation = useMutation({
    mutationFn: async () => {
      const { error: saveError } = await supabase.rpc("save_clan", {
        p_family_id: familyId,
        p_clan: {
          ...Object.fromEntries(Object.entries(details).map(([key, text]) => [key, text.trim()])),
          language_code: language || null,
        },
        ...(clan ? { p_clan_id: clan.id } : {}),
        p_surname_variants: addSurnameVariants(variants, typedVariant),
      });
      if (saveError) throw saveError;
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
  /** Ties one text box to its detail. */
  const detail = (key: keyof typeof details) => ({
    value: details[key],
    onChange: (event: { target: { value: string } }) =>
      setDetails((current) => ({ ...current, [key]: event.target.value })),
  });
  return (
    <form onSubmit={submit} className="space-y-4">
      <Field label="Clan name" htmlFor="clan-name">
        <Input
          id="clan-name"
          autoFocus
          {...detail("clan_name")}
          required
          className="h-12 rounded-xl"
        />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Branch (optional)" htmlFor="clan-branch">
          <Input id="clan-branch" {...detail("clan_branch")} className="h-12 rounded-xl" />
        </Field>
        <Field label="Totem: seboko or sereto (optional)" htmlFor="clan-totem">
          <Input
            id="clan-totem"
            {...detail("totem")}
            placeholder="For example, Kwena (crocodile)"
            className="h-12 rounded-xl"
          />
        </Field>
      </div>
      <SurnameVariantsField
        variants={variants}
        typed={typedVariant}
        onVariantsChange={setVariants}
        onTypedChange={setTypedVariant}
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Ancestral village (optional)" htmlFor="clan-village">
          <Input id="clan-village" {...detail("ancestral_village")} className="h-12 rounded-xl" />
        </Field>
        <Field label="Province or region (optional)" htmlFor="clan-province">
          <Input
            id="clan-province"
            list="clan-provinces"
            {...detail("province")}
            className="h-12 rounded-xl"
          />
          <datalist id="clan-provinces">
            {southAfricanProvinces.map((province) => (
              <option key={province} value={province} />
            ))}
          </datalist>
        </Field>
      </div>
      <Field
        label="Traditional leadership (optional)"
        htmlFor="clan-leadership"
        hint="A royal house, chief or traditional council your clan recognises."
      >
        <Input
          id="clan-leadership"
          {...detail("traditional_leadership")}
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
      <Field label="Origin story" htmlFor="clan-story">
        <Textarea
          id="clan-story"
          {...detail("origin_story")}
          placeholder="Where the clan comes from, as your family tells it."
          className="min-h-32 rounded-xl"
        />
      </Field>
      <FormError message={error} />
      <SubmitButton busy={mutation.isPending}>Save clan details</SubmitButton>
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
  data,
  userId,
  onCreated,
}: {
  data: FamilyWorkspace;
  userId: string;
  onCreated: (token: string) => void;
}) {
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("viewer");
  const [personId, setPersonId] = useState("");
  const [error, setError] = useState("");
  const mutation = useMutation({
    mutationFn: async () => {
      const { data: invite, error: saveError } = await supabase
        .from("family_invites")
        .insert({
          family_id: data.family.id,
          person_id: personId || null,
          created_by: userId,
          role,
          invited_email: email.trim() ? email.trim().toLowerCase() : null,
        })
        .select("token")
        .single();
      if (saveError) throw saveError;
      return invite.token;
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
      {data.people.length > 0 && (
        <div className="space-y-2">
          <PersonSearchPicker
            label="Which person on the tree are they? (optional)"
            data={data}
            choices={unclaimedPeople(data.people, data.roles)}
            chosen={data.people.find((person) => person.id === personId)}
            onChange={setPersonId}
          />
          <p className="text-xs leading-5 text-muted-foreground">
            When they accept, the family tree opens on this person for them. They can change it.
          </p>
        </div>
      )}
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
const PROFILE_EDGES: PhotoEdges = [PROFILE_PHOTO_EDGE];

export function ProfileForm({ profile, onSaved }: { profile: Profile; onSaved: () => void }) {
  const [displayName, setDisplayName] = useState(profile.display_name);
  const [photos, setPhotos] = useState<File[]>([]);
  const [photo] = photos;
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
          onChange={(event) => setPhotos(Array.from(event.currentTarget.files ?? []))}
          className="h-auto rounded-xl py-2.5 file:mr-3 file:rounded-md file:border-0 file:bg-secondary file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-secondary-foreground"
        />
        <PhotoSavings files={photos} edges={PROFILE_EDGES} />
      </Field>
      <p className="text-xs leading-5 text-muted-foreground">
        Only people in families you share can see your name and photo.
      </p>
      <FormError message={error} />
      <SubmitButton busy={mutation.isPending}>Save my profile</SubmitButton>
    </form>
  );
}

const nameOf = (file: File) => file.name.replace(/\.[^.]+$/, "");

const todaysDate = (): HeritageDate => {
  const today = new Date();
  return {
    year: today.getFullYear(),
    month: today.getMonth() + 1,
    day: today.getDate(),
    precision: "exact",
  };
};

/** Adds chosen files to the family's memories, or a voice story recorded here and now. */
export function MemoryUploadForm({
  familyId,
  people,
  albums,
  files: chosenFiles = [],
  recording = false,
  onSaved,
}: {
  familyId: string;
  people: Person[];
  albums: Database["public"]["Tables"]["albums"]["Row"][];
  files?: File[];
  /** Records a voice story instead of adding files. */
  recording?: boolean;
  onSaved: (result: UploadResult) => void;
}) {
  const [recordedFiles, setRecordedFiles] = useState<File[]>([]);
  const files = recording ? recordedFiles : chosenFiles;
  const recorder = useVoiceRecorder((file) => setRecordedFiles([file]), "voice-story");
  const [caption, setCaption] = useState("");
  const [personIds, setPersonIds] = useState<string[]>([]);
  const [albumId, setAlbumId] = useState("none");
  const recordings = files.filter((file) => memoryKind(file) === "audio");
  const [history, setHistory] = useState({
    ...noHistoryDetails,
    title: recording
      ? `Voice story, ${formatHeritageDate(todaysDate())}`
      : recordings[0]
        ? nameOf(recordings[0])
        : "",
  });
  const [when, setWhen] = useState(() => (recording ? toDateDraft(todaysDate()) : noDate));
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
        const kind = memoryKind(file);
        try {
          const [stored, thumb] =
            kind === "photo"
              ? await photoFiles(familyId, file, MEMORY_EDGES)
              : [originalFile(familyId, file, storedType(file))];
          await uploadAndSave(thumb ? [stored, thumb] : [stored], async () => {
            // The file's record, its tags and a recording's oral history entry are saved together.
            const { error: saveError } = await supabase.rpc("save_memory", {
              p_family_id: familyId,
              p_media_type: kind,
              p_storage_path: stored.path,
              ...(thumb ? { p_thumb_storage_path: thumb.path } : {}),
              p_title:
                kind === "audio" && recordings.length === 1
                  ? history.title.trim() || nameOf(file)
                  : nameOf(file),
              p_mime_type: stored.contentType,
              p_file_size_bytes: stored.body.size,
              p_caption: caption.trim(),
              p_person_ids: personIds,
              ...(kind === "audio"
                ? {
                    ...(history.storyteller_person_id
                      ? { p_storyteller_person_id: history.storyteller_person_id }
                      : {}),
                    p_history: {
                      language_code: history.language_code,
                      source_type_code: history.source_type_code,
                      recorded_location: history.recorded_location,
                      summary: history.summary,
                      transcript: history.transcript,
                    },
                  }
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
      // The form stays open, because this is the only copy of the recording.
      if (recording && skipped) throw new Error("The recording was not saved");
      return { added, skipped };
    },
    onSuccess: onSaved,
    onError: () =>
      setError(
        recording
          ? "We couldn't save your recording yet, but it is still here. Check your connection, keep this page open and try again."
          : "We couldn't add these memories yet. Check your connection and try again.",
      ),
  });
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const { date, problem } = readDateDraft(when);
    setError(problem ? `Recording or memory date: ${problem}` : "");
    if (date) mutation.mutate(date);
  };
  const voiceRecorder = recording && (
    <VoiceRecorder
      recorder={recorder}
      file={files[0] ?? null}
      onDelete={() => setRecordedFiles([])}
      instead="You can also close this and add a voice note with Upload memories."
    />
  );
  // The questions wait until there is a recording to describe.
  if (voiceRecorder && !files.length) return voiceRecorder;
  return (
    <form onSubmit={submit} className="space-y-4">
      {voiceRecorder || (
        <div className="space-y-1 rounded-xl bg-secondary/60 p-4">
          <p className="text-sm font-semibold">
            {files.length} {files.length === 1 ? "file" : "files"} selected
          </p>
          <p className="wrap-anywhere text-xs text-muted-foreground">
            {files.map((file) => file.name).join(" · ")}
          </p>
          <PhotoSavings files={files} edges={MEMORY_EDGES} />
        </div>
      )}
      <Field label="Caption or memory note" htmlFor="memory-caption">
        <Textarea
          id="memory-caption"
          autoFocus={!recording}
          value={caption}
          onChange={(event) => setCaption(event.target.value)}
          placeholder={
            recordings.length === files.length
              ? "A short name or note to show beside the recording"
              : "Who is in this picture? What should be remembered?"
          }
          className="min-h-24 rounded-xl"
        />
      </Field>
      <ApproximateDatePicker
        id="memory-date"
        label="Recording or memory date"
        value={when}
        onChange={setWhen}
      />
      {recordings.length > 0 && (
        <fieldset className="min-w-0 space-y-4 rounded-2xl border border-border p-4">
          <legend className="px-1 text-sm font-semibold">
            {recordings.length === 1 ? "About the recording" : "About the recordings"}
          </legend>
          <OralHistoryFields
            id="memory-history"
            details={history}
            onChange={setHistory}
            people={people}
            recordings={recordings.length}
          />
        </fieldset>
      )}
      <PeoplePicker
        id="memory-people"
        label={
          recordings.length === files.length
            ? "Who is mentioned? (optional)"
            : recordings.length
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
        {recording
          ? "Your recording is kept in private file storage."
          : "Private file storage · up to 100 MB per item. Large photos are made smaller before they are saved, so keep your own copy of the originals."}
      </p>
      <FormError message={error} />
      <SubmitButton busy={mutation.isPending}>
        {recording ? "Save this voice story" : "Save family memories"}
      </SubmitButton>
    </form>
  );
}
