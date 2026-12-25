import { useMutation } from "@tanstack/react-query";
import { useState, type FormEvent, type ReactNode } from "react";
import { ArrowRight, LoaderCircle } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { Database } from "@/integrations/supabase/types";
import { supabase } from "@/integrations/supabase/client";
import {
  ancestrySubtypes,
  partnerSubtypes,
  relationshipDetailLabel,
  wouldCreateAncestryCycle,
} from "@/lib/heritage-data";

type Person = Database["public"]["Tables"]["persons"]["Row"];
type Relationship = Database["public"]["Tables"]["relationships"]["Row"];
type Clan = Database["public"]["Tables"]["clan_profiles"]["Row"];
type Family = Database["public"]["Tables"]["families"]["Row"];
type Profile = Database["public"]["Tables"]["profiles"]["Row"];
type PersonDraft = Database["public"]["Tables"]["persons"]["Insert"];
type UploadResult = { added: number; skipped: number };

const MAX_UPLOAD_BYTES = 100 * 1024 * 1024;

const controlClass =
  "min-h-11 w-full rounded-xl border border-input bg-background px-3 text-sm text-foreground outline-none transition focus-visible:ring-2 focus-visible:ring-ring";
const ethnicGroups = [
  ["pedi", "Pedi / Sepedi"],
  ["tswana", "Tswana"],
  ["zulu", "Zulu"],
  ["xhosa", "Xhosa"],
  ["venda", "Venda"],
  ["tsonga", "Tsonga"],
  ["sotho", "Sotho"],
  ["ndebele", "Ndebele"],
  ["swati", "Swati"],
  ["other", "Another group"],
] as const;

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

/** Saves a new family's cover photo. Returns what went wrong, or null once it is saved. */
async function saveCover(familyId: string, file: File): Promise<string | null> {
  if (!file.type.startsWith("image/")) return "The file you chose is not a photo.";
  if (file.size > MAX_UPLOAD_BYTES) return "The photo you chose is larger than 100 MB.";
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(-110);
  const storagePath = `${familyId}/${crypto.randomUUID()}-${safeName}`;
  const { error: uploadError } = await supabase.storage
    .from("heritage-media")
    .upload(storagePath, file, { contentType: file.type, upsert: false });
  if (uploadError) return "The photo could not be uploaded.";
  const { error: coverError } = await supabase
    .from("families")
    .update({ cover_image_url: storagePath })
    .eq("id", familyId);
  if (coverError) {
    await supabase.storage.from("heritage-media").remove([storagePath]);
    return "The photo could not be saved.";
  }
  return null;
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
  const [birthDate, setBirthDate] = useState("");
  const [homeVillage, setHomeVillage] = useState("");
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [error, setError] = useState("");
  const mutation = useMutation({
    mutationFn: async () => {
      const { data: familyId, error: createError } = await supabase.rpc("create_family_space", {
        p_surname: surname.trim(),
        p_motto: motto.trim(),
        p_description: description.trim(),
        p_self_name: fullName.trim(),
        ...(birthDate ? { p_birth_date: birthDate } : {}),
        p_home_village: homeVillage.trim(),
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
    setError("");
    mutation.mutate();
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
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Your birth date" htmlFor="family-self-birth">
          <Input
            id="family-self-birth"
            type="date"
            value={birthDate}
            onChange={(event) => setBirthDate(event.target.value)}
            className="h-12 rounded-xl"
          />
        </Field>
        <Field label="Home village or place" htmlFor="family-village">
          <Input
            id="family-village"
            value={homeVillage}
            onChange={(event) => setHomeVillage(event.target.value)}
            placeholder="Optional"
            className="h-12 rounded-xl"
          />
        </Field>
      </div>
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

export function PersonForm({
  familyId,
  person,
  onSaved,
}: {
  familyId: string;
  person?: Person;
  onSaved: () => void;
}) {
  const [fullName, setFullName] = useState(person?.full_name ?? "");
  const [surname, setSurname] = useState(person?.surname ?? "");
  const [gender, setGender] = useState(person?.gender ?? "unspecified");
  const [birthDate, setBirthDate] = useState(person?.birth_date ?? "");
  const [deathDate, setDeathDate] = useState(person?.death_date ?? "");
  const [homeVillage, setHomeVillage] = useState(person?.home_village ?? "");
  const [townCity, setTownCity] = useState(person?.town_city ?? "");
  const [province, setProvince] = useState(person?.province ?? "");
  const [biography, setBiography] = useState(person?.biography ?? "");
  const [clanName, setClanName] = useState(person?.clan_name ?? "");
  const [clanDescription, setClanDescription] = useState(person?.clan_description ?? "");
  const [praiseName, setPraiseName] = useState(person?.praise_name ?? "");
  const [ethnicGroup, setEthnicGroup] = useState(person?.ethnic_group ?? "other");
  const [error, setError] = useState("");
  const mutation = useMutation({
    mutationFn: async () => {
      const draft: PersonDraft = {
        family_id: familyId,
        full_name: fullName.trim(),
        surname: surname.trim(),
        gender,
        birth_date: birthDate || null,
        death_date: deathDate || null,
        home_village: homeVillage.trim(),
        town_city: townCity.trim(),
        province: province.trim(),
        biography: biography.trim(),
        clan_name: clanName.trim(),
        clan_description: clanDescription.trim(),
        praise_name: praiseName.trim(),
        ethnic_group: ethnicGroup,
      };
      const result = person
        ? await supabase.from("persons").update(draft).eq("id", person.id)
        : await supabase.from("persons").insert(draft);
      if (result.error) throw result.error;
      return true;
    },
    onSuccess: onSaved,
    onError: () =>
      setError("We couldn't save that person's details. Please check the fields and try again."),
  });
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    mutation.mutate();
  };
  return (
    <form onSubmit={submit} className="space-y-4">
      <Field label="Full name" htmlFor="person-name">
        <Input
          id="person-name"
          autoFocus
          value={fullName}
          onChange={(event) => setFullName(event.target.value)}
          required
          className="h-12 rounded-xl"
        />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Surname" htmlFor="person-surname">
          <Input
            id="person-surname"
            value={surname}
            onChange={(event) => setSurname(event.target.value)}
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
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Birth date" htmlFor="person-birth">
          <Input
            id="person-birth"
            type="date"
            value={birthDate}
            onChange={(event) => setBirthDate(event.target.value)}
            className="h-12 rounded-xl"
          />
        </Field>
        <Field label="Death date" htmlFor="person-death">
          <Input
            id="person-death"
            type="date"
            value={deathDate}
            onChange={(event) => setDeathDate(event.target.value)}
            className="h-12 rounded-xl"
          />
        </Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Home village" htmlFor="person-village">
          <Input
            id="person-village"
            value={homeVillage}
            onChange={(event) => setHomeVillage(event.target.value)}
            className="h-12 rounded-xl"
          />
        </Field>
        <Field label="Town or city" htmlFor="person-town">
          <Input
            id="person-town"
            value={townCity}
            onChange={(event) => setTownCity(event.target.value)}
            className="h-12 rounded-xl"
          />
        </Field>
      </div>
      <Field label="Province" htmlFor="person-province">
        <Input
          id="person-province"
          value={province}
          onChange={(event) => setProvince(event.target.value)}
          placeholder="Optional"
          className="h-12 rounded-xl"
        />
      </Field>
      <Field label="Family or clan name" htmlFor="person-clan">
        <Input
          id="person-clan"
          value={clanName}
          onChange={(event) => setClanName(event.target.value)}
          className="h-12 rounded-xl"
        />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Praise name" htmlFor="person-praise">
          <Input
            id="person-praise"
            value={praiseName}
            onChange={(event) => setPraiseName(event.target.value)}
            className="h-12 rounded-xl"
          />
        </Field>
        <Field label="Ethnic group" htmlFor="person-ethnic">
          <select
            id="person-ethnic"
            value={ethnicGroup}
            onChange={(event) => setEthnicGroup(event.target.value)}
            className={controlClass}
          >
            {ethnicGroups.map(([value, name]) => (
              <option key={value} value={value}>
                {name}
              </option>
            ))}
          </select>
        </Field>
      </div>
      <Field label="Clan or family notes" htmlFor="person-clan-notes">
        <Textarea
          id="person-clan-notes"
          value={clanDescription}
          onChange={(event) => setClanDescription(event.target.value)}
          className="min-h-20 rounded-xl"
        />
      </Field>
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
      <SubmitButton busy={mutation.isPending}>
        {person ? "Save family member" : "Add family member"}
      </SubmitButton>
    </form>
  );
}

export function RelationshipForm({
  familyId,
  people,
  initialFirst,
  relationship: existing,
  relationships,
  onSaved,
}: {
  familyId: string;
  people: Person[];
  initialFirst?: string;
  relationship?: Relationship;
  relationships: Relationship[];
  onSaved: () => void;
}) {
  const [first, setFirst] = useState(existing?.person_id ?? initialFirst ?? "");
  const [second, setSecond] = useState(existing?.related_person_id ?? "");
  const [relationship, setRelationship] = useState(existing?.relationship_type ?? "parent");
  const [subtype, setSubtype] = useState(existing?.relationship_subtype ?? "biological");
  const [certainty, setCertainty] = useState(existing?.certainty ?? "confirmed");
  const [notes, setNotes] = useState(existing?.notes ?? "");
  const subtypes = relationship === "spouse" ? partnerSubtypes : ancestrySubtypes;
  const contextualSubtype = subtypes.some((value) => value === subtype)
    ? subtype
    : relationship === "spouse"
      ? "spouse"
      : "biological";
  const [error, setError] = useState("");
  const mutation = useMutation({
    mutationFn: async () => {
      if (!first || !second || first === second)
        throw new Error("Choose two different family members.");
      const draft = {
        family_id: familyId,
        person_id: first,
        related_person_id: second,
        relationship_type: relationship,
        relationship_subtype:
          relationship === "sibling" || relationship === "other" ? subtype : contextualSubtype,
        certainty,
        notes: notes.trim(),
      };
      if (wouldCreateAncestryCycle(draft, relationships, existing?.id))
        throw new Error(
          "This connection would create circular ancestry. A person cannot be their own ancestor.",
        );
      const result = existing
        ? await supabase
            .from("relationships")
            .update(draft)
            .eq("id", existing.id)
            .eq("family_id", familyId)
            .select("id")
        : await supabase.from("relationships").insert(draft).select("id");
      const saveError = result.error;
      if (saveError) throw saveError;
      if (!result.data?.length)
        throw new Error("This connection was not saved. Please reload and try again.");
      return true;
    },
    onSuccess: onSaved,
    onError: (reason) =>
      setError(
        reason &&
          typeof reason === "object" &&
          "message" in reason &&
          typeof reason.message === "string" &&
          /different|circular ancestry|not saved/.test(reason.message)
          ? reason.message
          : "We couldn't connect those family members. Please try again.",
      ),
  });
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    mutation.mutate();
  };
  return (
    <form onSubmit={submit} className="space-y-4">
      <Field label="First family member" htmlFor="relative-first">
        <select
          id="relative-first"
          value={first}
          onChange={(event) => setFirst(event.target.value)}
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
      <Field label="How are they connected?" htmlFor="relative-type">
        <select
          id="relative-type"
          value={relationship}
          onChange={(event) => setRelationship(event.target.value)}
          className={controlClass}
        >
          <option value="parent">Is a parent of</option>
          <option value="child">Is a child of</option>
          <option value="spouse">Is a partner of</option>
          <option value="sibling">Is a sibling of</option>
          {existing?.relationship_type === "other" && (
            <option value="other">Another connection</option>
          )}
        </select>
      </Field>
      <Field label="Second family member" htmlFor="relative-second">
        <select
          id="relative-second"
          value={second}
          onChange={(event) => setSecond(event.target.value)}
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
      {(relationship === "parent" || relationship === "child" || relationship === "spouse") && (
        <Field label="Relationship subtype" htmlFor="relative-subtype">
          <select
            id="relative-subtype"
            value={contextualSubtype}
            onChange={(event) => setSubtype(event.target.value)}
            className={controlClass}
          >
            {subtypes.map((value) => (
              <option key={value} value={value}>
                {relationshipDetailLabel(value)}
              </option>
            ))}
          </select>
        </Field>
      )}
      <Field label="Certainty" htmlFor="relative-certainty">
        <select
          id="relative-certainty"
          value={certainty}
          onChange={(event) => setCertainty(event.target.value)}
          className={controlClass}
        >
          {["confirmed", "oral_tradition", "uncertain"].map((value) => (
            <option key={value} value={value}>
              {relationshipDetailLabel(value)}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Connection notes" htmlFor="relative-notes">
        <Textarea
          id="relative-notes"
          value={notes}
          onChange={(event) => setNotes(event.target.value)}
          className="rounded-xl"
        />
      </Field>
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
  const [description, setDescription] = useState(clan?.clan_description ?? "");
  const [group, setGroup] = useState(clan?.ethnic_group ?? "other");
  const [error, setError] = useState("");
  const mutation = useMutation({
    mutationFn: async () => {
      const result = clan
        ? await supabase
            .from("clan_profiles")
            .update({
              clan_name: name.trim(),
              clan_description: description.trim(),
              ethnic_group: group,
            })
            .eq("id", clan.id)
        : await supabase.from("clan_profiles").insert({
            family_id: familyId,
            clan_name: name.trim(),
            clan_description: description.trim(),
            ethnic_group: group,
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
      <Field label="Ethnic group" htmlFor="clan-group">
        <select
          id="clan-group"
          value={group}
          onChange={(event) => setGroup(event.target.value)}
          className={controlClass}
        >
          {ethnicGroups.map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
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
        content: content.trim(),
        person_id: personId === "none" ? null : personId,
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
      <Field label="For a particular person (optional)" htmlFor="poetry-person">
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
  const [description, setDescription] = useState("");
  const [type, setType] = useState("milestone");
  const [date, setDate] = useState("");
  const [location, setLocation] = useState("");
  const [personId, setPersonId] = useState("none");
  const [error, setError] = useState("");
  const mutation = useMutation({
    mutationFn: async () => {
      const { error: saveError } = await supabase.from("timeline_events").insert({
        family_id: familyId,
        created_by: userId,
        title: title.trim(),
        description: description.trim(),
        event_type: type,
        event_date: date || null,
        location: location.trim(),
        person_id: personId === "none" ? null : personId,
      });
      if (saveError) throw saveError;
      return true;
    },
    onSuccess: onSaved,
    onError: () => setError("We couldn't add that memory to the timeline yet."),
  });
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    mutation.mutate();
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
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="When" htmlFor="event-date">
          <Input
            id="event-date"
            type="date"
            value={date}
            onChange={(event) => setDate(event.target.value)}
            required
            className="h-12 rounded-xl"
          />
        </Field>
        <Field label="Where" htmlFor="event-place">
          <Input
            id="event-place"
            value={location}
            onChange={(event) => setLocation(event.target.value)}
            className="h-12 rounded-xl"
          />
        </Field>
      </div>
      <Field label="Related person (optional)" htmlFor="event-person">
        <select
          id="event-person"
          value={personId}
          onChange={(event) => setPersonId(event.target.value)}
          className={controlClass}
        >
          <option value="none">The wider family</option>
          {people.map((person) => (
            <option key={person.id} value={person.id}>
              {person.full_name}
            </option>
          ))}
        </select>
      </Field>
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

export function ProfileForm({ profile, onSaved }: { profile: Profile; onSaved: () => void }) {
  const [displayName, setDisplayName] = useState(profile.display_name);
  const [avatarUrl, setAvatarUrl] = useState(profile.avatar_url ?? "");
  const [error, setError] = useState("");
  const mutation = useMutation({
    mutationFn: async () => {
      const { error: saveError } = await supabase
        .from("profiles")
        .update({ display_name: displayName.trim(), avatar_url: avatarUrl.trim() || null })
        .eq("id", profile.id);
      if (saveError) throw saveError;
      return true;
    },
    onSuccess: onSaved,
    onError: () => setError("We couldn't save your profile yet. Please try again."),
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
      <Field label="Profile photo link (optional)" htmlFor="profile-avatar">
        <Input
          id="profile-avatar"
          type="url"
          value={avatarUrl}
          onChange={(event) => setAvatarUrl(event.target.value)}
          placeholder="https://…"
          className="h-12 rounded-xl"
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

export function MemoryUploadForm({
  familyId,
  userId,
  people,
  albums,
  files,
  onSaved,
}: {
  familyId: string;
  userId: string;
  people: Person[];
  albums: Database["public"]["Tables"]["albums"]["Row"][];
  files: File[];
  onSaved: (result: UploadResult) => void;
}) {
  const [caption, setCaption] = useState("");
  const [personId, setPersonId] = useState("none");
  const [albumId, setAlbumId] = useState("none");
  const [recordingDate, setRecordingDate] = useState("");
  const [error, setError] = useState("");
  const mutation = useMutation({
    mutationFn: async () => {
      let added = 0;
      let skipped = 0;
      for (const file of files) {
        if (file.size > MAX_UPLOAD_BYTES) {
          skipped += 1;
          continue;
        }
        const mime = file.type.toLowerCase();
        const extension = file.name.split(".").pop()?.toLowerCase() ?? "";
        const kind = mime.startsWith("image/")
          ? "photo"
          : mime.startsWith("audio/") ||
              ["mp3", "wav", "m4a", "aac", "ogg", "webm"].includes(extension)
            ? "audio"
            : "document";
        const contentType =
          mime ||
          (extension === "pdf"
            ? "application/pdf"
            : extension === "doc"
              ? "application/msword"
              : extension === "docx"
                ? "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                : "application/octet-stream");
        const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(-110);
        const storagePath = `${familyId}/${crypto.randomUUID()}-${safeName}`;
        const { error: uploadError } = await supabase.storage
          .from("heritage-media")
          .upload(storagePath, file, { contentType, upsert: false });
        if (uploadError) {
          skipped += 1;
          continue;
        }
        const title = file.name.replace(/\.[^.]+$/, "");
        // A recording and its oral history entry are saved together, so neither can exist alone.
        const { error: saveError } =
          kind === "audio"
            ? await supabase.rpc("save_audio_memory", {
                p_family_id: familyId,
                p_storage_path: storagePath,
                p_title: title,
                p_caption: caption.trim(),
                ...(personId === "none" ? {} : { p_person_id: personId }),
                ...(albumId === "none" ? {} : { p_album_id: albumId }),
                ...(recordingDate ? { p_recording_date: recordingDate } : {}),
              })
            : await supabase.from("media").insert({
                family_id: familyId,
                album_id: albumId === "none" ? null : albumId,
                person_id: personId === "none" ? null : personId,
                title,
                description: caption.trim(),
                media_type: kind,
                storage_path: storagePath,
                caption: caption.trim(),
                recording_date: recordingDate || null,
                contributor_id: userId,
              });
        if (saveError) {
          await supabase.storage.from("heritage-media").remove([storagePath]);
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
    setError("");
    mutation.mutate();
  };
  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="rounded-xl bg-secondary/60 p-4">
        <p className="text-sm font-semibold">
          {files.length} {files.length === 1 ? "file" : "files"} selected
        </p>
        <p className="mt-1 break-words text-xs text-muted-foreground">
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
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Tag a family member" htmlFor="memory-person">
          <select
            id="memory-person"
            value={personId}
            onChange={(event) => setPersonId(event.target.value)}
            className={controlClass}
          >
            <option value="none">No person selected</option>
            {people.map((person) => (
              <option key={person.id} value={person.id}>
                {person.full_name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Recording or memory date" htmlFor="memory-date">
          <Input
            id="memory-date"
            type="date"
            value={recordingDate}
            onChange={(event) => setRecordingDate(event.target.value)}
            className="h-12 rounded-xl"
          />
        </Field>
      </div>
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
        Private file storage · up to 100 MB per item.
      </p>
      <FormError message={error} />
      <SubmitButton busy={mutation.isPending}>Save family memories</SubmitButton>
    </form>
  );
}
