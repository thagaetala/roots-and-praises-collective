import { useMutation } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import {
  ChoiceOptions,
  controlClass,
  Field,
  FormError,
  SubmitButton,
} from "@/components/form-fields";
import { useWhoIsWho } from "@/components/who-is-who";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type { FamilyWorkspace } from "@/hooks/use-family-workspace";
import { noLookups, useHeritageLookups } from "@/hooks/use-heritage-lookups";
import { supabase } from "@/integrations/supabase/client";
import { describeChoice, languageTag, type Person } from "@/lib/heritage-data";

export type OralHistory = FamilyWorkspace["histories"][number];

/** What is known about a recording beyond its file, caption, album and date. */
export const noHistoryDetails = {
  title: "",
  language_code: "",
  source_type_code: "family_memory",
  storyteller_person_id: "",
  recorded_location: "",
  summary: "",
  transcript: "",
};
type HistoryDetails = typeof noHistoryDetails;

/**
 * The questions about a recording. When several are added together, only those with the same
 * answer for all of them are asked.
 */
export function OralHistoryFields({
  id,
  details,
  onChange,
  people,
  recordings = 1,
}: {
  id: string;
  details: HistoryDetails;
  onChange: (details: HistoryDetails) => void;
  people: (Pick<Person, "id" | "full_name"> & Partial<Person>)[];
  recordings?: number;
}) {
  const { data: lookups = noLookups } = useHeritageLookups();
  const hints = useWhoIsWho();
  /** Ties one box or list to its detail. */
  const detail = (key: keyof HistoryDetails) => ({
    value: details[key],
    onChange: (event: { target: { value: string } }) =>
      onChange({ ...details, [key]: event.target.value }),
  });
  return (
    <>
      {recordings === 1 && (
        <Field label="Name of the recording" htmlFor={`${id}-title`}>
          <Input id={`${id}-title`} {...detail("title")} required className="h-12 rounded-xl" />
        </Field>
      )}
      <Field
        label={
          recordings === 1 ? "Who tells the story in the recording?" : "Who tells the stories?"
        }
        htmlFor={`${id}-storyteller`}
        hint="The person speaking, not the people they talk about."
      >
        <select
          id={`${id}-storyteller`}
          {...detail("storyteller_person_id")}
          className={controlClass}
        >
          <option value="">Not sure or not in the family tree</option>
          {people.map((person) => (
            <option key={person.id} value={person.id}>
              {describeChoice(person, hints.get(person.id))}
            </option>
          ))}
        </select>
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Language spoken" htmlFor={`${id}-language`}>
          <select id={`${id}-language`} {...detail("language_code")} className={controlClass}>
            <option value="">Not said</option>
            <ChoiceOptions choices={lookups.languages} selected={details.language_code} />
          </select>
        </Field>
        <Field label="Where the story comes from" htmlFor={`${id}-source`}>
          <select id={`${id}-source`} {...detail("source_type_code")} className={controlClass}>
            <ChoiceOptions choices={lookups.source_types} selected={details.source_type_code} />
          </select>
        </Field>
      </div>
      <Field label="Where it was recorded (optional)" htmlFor={`${id}-location`}>
        <Input
          id={`${id}-location`}
          {...detail("recorded_location")}
          placeholder="For example, Gogo’s kitchen in Polokwane"
          className="h-12 rounded-xl"
        />
      </Field>
      {recordings === 1 && (
        <>
          <Field label="Summary (optional)" htmlFor={`${id}-summary`}>
            <Textarea
              id={`${id}-summary`}
              {...detail("summary")}
              placeholder="What the story is about, in a few sentences"
              className="min-h-24 rounded-xl"
            />
          </Field>
          <Field
            label="Transcript (optional)"
            htmlFor={`${id}-transcript`}
            hint="The story written down as it was spoken. You can add this later."
          >
            <Textarea
              id={`${id}-transcript`}
              {...detail("transcript")}
              lang={languageTag(details.language_code)}
              className="min-h-32 rounded-xl leading-7"
            />
          </Field>
        </>
      )}
    </>
  );
}

/** Changes what is written about a saved recording. The recording itself stays as it is. */
export function OralHistoryForm({
  history,
  people,
  onSaved,
}: {
  history: OralHistory;
  people: (Pick<Person, "id" | "full_name"> & Partial<Person>)[];
  onSaved: () => void;
}) {
  const [details, setDetails] = useState<HistoryDetails>({
    title: history.title,
    language_code: history.language_code ?? "",
    source_type_code: history.source_type_code,
    storyteller_person_id: history.storyteller_person_id ?? "",
    recorded_location: history.recorded_location,
    summary: history.summary,
    transcript: history.transcript,
  });
  const [error, setError] = useState("");
  const mutation = useMutation({
    mutationFn: async () => {
      // Asking for the row back turns a change that was refused into an error.
      const { error: saveError } = await supabase
        .from("oral_histories")
        .update({
          title: details.title.trim(),
          language_code: details.language_code || null,
          source_type_code: details.source_type_code,
          storyteller_person_id: details.storyteller_person_id || null,
          recorded_location: details.recorded_location.trim(),
          summary: details.summary.trim(),
          transcript: details.transcript.trim(),
        })
        .eq("id", history.id)
        .select("id")
        .single();
      if (saveError) throw saveError;
      return true;
    },
    onSuccess: onSaved,
    onError: () => setError("We couldn't save these details yet. Please try again."),
  });
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const named = Boolean(details.title.trim());
    setError(named ? "" : "Please give the recording a name.");
    if (named) mutation.mutate();
  };
  return (
    <form onSubmit={submit} className="space-y-4">
      <OralHistoryFields id="history" details={details} onChange={setDetails} people={people} />
      <FormError message={error} />
      <SubmitButton busy={mutation.isPending}>Save changes</SubmitButton>
    </form>
  );
}
