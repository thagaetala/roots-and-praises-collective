import { useMutation } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { ChoiceCards } from "@/components/approximate-date-picker";
import {
  ChoiceOptions,
  controlClass,
  Field,
  FormError,
  SubmitButton,
} from "@/components/form-fields";
import { RecitationField, type Recitation } from "@/components/recitation-field";
import { useWhoIsWho } from "@/components/who-is-who";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type { FamilyWorkspace } from "@/hooks/use-family-workspace";
import { noLookups, useHeritageLookups } from "@/hooks/use-heritage-lookups";
import { useVoiceRecorder } from "@/hooks/use-voice-recorder";
import { supabase } from "@/integrations/supabase/client";
import { clanLabel, describeChoice, languageTag } from "@/lib/heritage-data";
import { originalFile, storedType, uploadAndSave } from "@/lib/heritage-files";

export type Praise = FamilyWorkspace["poetry"][number];

export const praiseTypes = [
  { value: "dithoko", label: "Dithoko" },
  { value: "izithakazelo", label: "Izithakazelo" },
  { value: "clan_praises", label: "Clan praises" },
  { value: "family_motto", label: "Family motto" },
];

type ReciterKind = "unsaid" | "tree" | "elder";

export function PraiseForm({
  familyId,
  praise,
  data,
  onSaved,
}: {
  familyId: string;
  /** The saved praise being changed; left out for a new one. */
  praise?: Praise;
  data: Pick<FamilyWorkspace, "people" | "clans" | "media">;
  onSaved: () => void;
}) {
  const [details, setDetails] = useState({
    title: praise?.title ?? "",
    poetry_type: praise?.poetry_type ?? "clan_praises",
    language_code: praise?.language_code ?? "",
    source_type_code: praise?.source_type_code ?? "family_memory",
    clan_profile_id: praise?.clan_profile_id ?? "",
    vernacular_text: praise?.vernacular_text ?? "",
    translation_text: praise?.translation_text ?? "",
    reciter_person_id: praise?.reciter_person_id ?? "",
    reciter_label: praise?.reciter_label ?? "",
  });
  const [reciter, setReciter] = useState<ReciterKind>(
    praise?.reciter_person_id ? "tree" : praise?.reciter_label ? "elder" : "unsaid",
  );
  const [recitation, setRecitation] = useState<Recitation>(
    praise?.audio_media_id ? { mediaId: praise.audio_media_id } : null,
  );
  const recorder = useVoiceRecorder((file) => {
    setRecitation({ file, recorded: true });
    // A reminder to finish the recording has done its work.
    setError("");
  });
  const { data: lookups = noLookups } = useHeritageLookups();
  const hints = useWhoIsWho();
  const [error, setError] = useState("");

  const mutation = useMutation({
    mutationFn: async () => {
      const save = async (stored?: { path: string; body: Blob; contentType: string }) => {
        const { error: saveError } = await supabase.rpc("save_praise", {
          p_family_id: familyId,
          p_praise: {
            title: details.title.trim(),
            poetry_type: details.poetry_type,
            language_code: details.language_code || null,
            source_type_code: details.source_type_code,
            clan_profile_id: details.clan_profile_id || null,
            vernacular_text: details.vernacular_text.trim(),
            translation_text: details.translation_text.trim(),
            // Someone in the tree or an elder named in words, never both.
            reciter_person_id: (reciter === "tree" && details.reciter_person_id) || null,
            reciter_label: (reciter === "elder" && details.reciter_label.trim()) || null,
            audio_media_id: recitation && "mediaId" in recitation ? recitation.mediaId : null,
          },
          ...(praise ? { p_praise_id: praise.id } : {}),
          ...(stored
            ? {
                p_recitation: {
                  storage_path: stored.path,
                  mime_type: stored.contentType,
                  file_size_bytes: stored.body.size,
                },
              }
            : {}),
        });
        if (saveError) throw saveError;
        return true;
      };
      if (!recitation || !("file" in recitation)) return save();
      const { file } = recitation;
      const stored = originalFile(familyId, file, storedType(file));
      return uploadAndSave([stored], () => save(stored));
    },
    onSuccess: onSaved,
    onError: () => setError("We couldn't save these words just yet. Please try again."),
  });
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const problem =
      recorder.state !== "idle"
        ? "Choose Finished to end the recording first, then save."
        : !details.title.trim() || !details.vernacular_text.trim()
          ? "Please give these words a name, and write down the words themselves."
          : reciter === "elder" && !details.reciter_label.trim()
            ? "Please write who recited these words, or choose “Not said”."
            : "";
    setError(problem);
    if (!problem) mutation.mutate();
  };
  /** Ties one box or list to its detail. */
  const detail = (key: keyof typeof details) => ({
    value: details[key],
    onChange: (event: { target: { value: string } }) =>
      setDetails((current) => ({ ...current, [key]: event.target.value })),
  });

  return (
    <form onSubmit={submit} className="space-y-5">
      <Field label="A name for these words" htmlFor="poetry-title">
        <Input
          id="poetry-title"
          autoFocus={!praise}
          {...detail("title")}
          placeholder="For example, Praise of the Mokoena"
          required
          className="h-12 rounded-xl"
        />
      </Field>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Tradition" htmlFor="poetry-type">
          <select id="poetry-type" {...detail("poetry_type")} className={controlClass}>
            {praiseTypes.map((type) => (
              <option key={type.value} value={type.value}>
                {type.label}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Language" htmlFor="poetry-language">
          <select id="poetry-language" {...detail("language_code")} className={controlClass}>
            <option value="">Not said</option>
            <ChoiceOptions choices={lookups.languages} selected={details.language_code} />
          </select>
        </Field>
        <Field label="Where the words come from" htmlFor="poetry-source">
          <select id="poetry-source" {...detail("source_type_code")} className={controlClass}>
            <ChoiceOptions choices={lookups.source_types} selected={details.source_type_code} />
          </select>
        </Field>
        {data.clans.length > 0 && (
          <Field label="Clan (optional)" htmlFor="poetry-clan">
            <select id="poetry-clan" {...detail("clan_profile_id")} className={controlClass}>
              <option value="">No particular clan</option>
              {data.clans.map((clan) => (
                <option key={clan.id} value={clan.id}>
                  {clanLabel(clan)}
                </option>
              ))}
            </select>
          </Field>
        )}
      </div>
      <Field
        label="The words, as they are recited"
        htmlFor="poetry-content"
        hint="Keep each line as it is remembered. Separate verses with a blank line."
      >
        <Textarea
          id="poetry-content"
          {...detail("vernacular_text")}
          lang={languageTag(details.language_code)}
          required
          className="min-h-44 rounded-xl font-serif text-base leading-7"
        />
      </Field>
      <Field
        label="Translation (optional)"
        htmlFor="poetry-translation"
        hint="Use the same number of verses, and each one is shown beside its translation."
      >
        <Textarea
          id="poetry-translation"
          {...detail("translation_text")}
          className="min-h-32 rounded-xl text-base leading-7"
        />
      </Field>
      <fieldset className="min-w-0 space-y-3">
        <legend className="mb-2 text-sm font-medium">Recited or passed on by</legend>
        <ChoiceCards
          name="poetry-reciter"
          options={[
            { value: "unsaid", label: "Not said" },
            { value: "tree", label: "Someone in our tree" },
            { value: "elder", label: "An elder not in our tree" },
          ]}
          value={reciter}
          onChange={setReciter}
          className="sm:grid-cols-3"
        />
        {reciter === "tree" && (
          <select
            aria-label="Who recited it"
            required
            {...detail("reciter_person_id")}
            className={controlClass}
          >
            <option value="">Choose a relative</option>
            {data.people.map((person) => (
              <option key={person.id} value={person.id}>
                {describeChoice(person, hints.get(person.id))}
              </option>
            ))}
          </select>
        )}
        {reciter === "elder" && (
          <Input
            aria-label="Name of the elder"
            required
            {...detail("reciter_label")}
            placeholder="For example, Ntate Mokoena of Qwaqwa"
            className="h-12 rounded-xl"
          />
        )}
      </fieldset>
      <RecitationField
        value={recitation}
        onChange={setRecitation}
        recorder={recorder}
        media={data.media}
      />
      <FormError message={error} />
      <SubmitButton busy={mutation.isPending}>
        {praise ? "Save changes" : "Keep these words"}
      </SubmitButton>
    </form>
  );
}
