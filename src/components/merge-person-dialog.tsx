import { getPersonDisplayName } from "@/lib/heritage-data";
import { toast } from "sonner";
import { useFamilyUpdates } from "@/hooks/use-family-workspace";
import { DismissedDuplicatePairs } from "@/components/dismissed-duplicate-pairs";
import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { PersonPortrait } from "@/components/person-portrait";
import { PersonSearchPicker } from "@/components/person-search-picker";
import type { FamilyWorkspace } from "@/hooks/use-family-workspace";
import { supabase } from "@/integrations/supabase/client";
import {
  findDuplicatePersonPairs,
  duplicatePairKey,
  clanNamesOf,
  describeLifeDates,
  relationHints,
  formatHeritageDate,
} from "@/lib/heritage-data";
import {
  combinedBiography,
  mergeCounts,
  mergedPersonFields,
  emptyMergeValue,
  mergeGroups,
  mergeValue,
} from "@/lib/person-merge";

export function MergePersonDialog({
  data,
  firstId,
  secondId,
  onSaved,
  userId,
  onClose,
}: {
  data: FamilyWorkspace;
  firstId: string;
  secondId?: string;
  onSaved: (id: string) => void;
  userId: string;
  onClose: () => void;
}) {
  const { update } = useFamilyUpdates(data.family.id);
  const [keepId, setKeepId] = useState(firstId);
  const [removeId, setRemoveId] = useState(secondId ?? "");
  const [choices, setChoices] = useState<Record<string, string>>({});
  const [story, setStory] = useState<string | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const keep = data.people.find((person) => person.id === keepId);
  const remove = data.people.find((person) => person.id === removeId);
  const hints = relationHints(data.people, data.parentLinks);
  const reset = () => {
    setChoices({});
    setStory(null);
    setConfirmed(false);
    merge.reset();
  };
  const merge = useMutation({
    mutationFn: async () => {
      if (!keep || !remove || !confirmed || data.role !== "owner")
        throw new Error("Choose two relatives and confirm the merge.");
      const { data: id, error } = await supabase.rpc("merge_duplicate_person", {
        p_family_id: data.family.id,
        p_keep_person_id: keep.id,
        p_remove_person_id: remove.id,
        p_merged_fields: mergedPersonFields(
          keep,
          remove,
          choices,
          story ?? combinedBiography(keep, remove),
        ),
      });
      if (error) throw error;
      if (!id) throw new Error("The merge was not confirmed. Please refresh before trying again.");
      return id;
    },
    onSuccess: (id) => onSaved(id),
  });
  const dismiss = useMutation({
    mutationFn: async () => {
      if (!keep || !remove || data.role !== "owner") throw new Error("Choose two relatives first.");
      const [a, b] = [keep.id, remove.id].sort();
      if (!a || !b) throw new Error("Choose two relatives first.");
      const { data: rows, error } = await supabase
        .from("person_duplicate_dismissals")
        .upsert(
          { family_id: data.family.id, person_a_id: a, person_b_id: b, dismissed_by: userId },
          { onConflict: "family_id,person_a_id,person_b_id", ignoreDuplicates: true },
        )
        .select("*");
      if (error) throw error;
      return rows ?? [];
    },
    onSuccess: (rows) => {
      update("duplicateDismissals", (current) => [
        ...current,
        ...rows.filter((row) => !current.some((saved) => saved.id === row.id)),
      ]);
      toast.success("Marked as two different people — we won't flag this pair again.");
      const next = findDuplicatePersonPairs(data.people, {
        relationships: data.relationships,
        dismissedPairs: [
          ...(data.duplicateDismissals ?? []),
          { person_a_id: keepId, person_b_id: removeId },
        ],
      })[0];
      reset();
      if (next) {
        setKeepId(next.first.id);
        setRemoveId(next.second.id);
      } else onClose();
    },
  });
  if (data.role !== "owner" || !keep) return null;
  const description = (person: typeof keep) =>
    [
      getPersonDisplayName(person),
      describeLifeDates(person),
      clanNamesOf(person),
      hints.get(person.id),
    ]
      .filter(Boolean)
      .join(" · ");
  const counts = remove ? mergeCounts(data, remove.id) : null;
  const fields = remove
    ? mergedPersonFields(keep, remove, choices, story ?? combinedBiography(keep, remove))
    : null;
  const problem =
    merge.error && typeof merge.error === "object" && "message" in merge.error
      ? String(merge.error.message)
      : "The merge could not be saved. Please refresh and try again.";
  return (
    <div className="min-w-0 space-y-5">
      <p className="text-sm leading-6">
        Only merge records you know describe the same person. Similar names can belong to different
        generations. This cannot be undone automatically.
      </p>
      <fieldset disabled={merge.isPending || dismiss.isPending} className="min-w-0 space-y-5">
        <div className="rounded-xl border border-border bg-secondary/40 p-3">
          <p className="text-sm font-semibold">Record to keep</p>
          <p className="mt-1 text-sm wrap-anywhere">{description(keep)}</p>
        </div>
        <PersonSearchPicker
          label="Duplicate record"
          data={data}
          primary={keep}
          chosen={remove}
          onChange={(id) => {
            setRemoveId(id);
            reset();
          }}
        />
        {remove && fields && (
          <>
            <Button
              variant="outline"
              className="h-12 w-full whitespace-normal rounded-xl"
              onClick={() => {
                setKeepId(remove.id);
                setRemoveId(keep.id);
                reset();
              }}
            >
              Swap who to keep
            </Button>
            <Button
              variant="outline"
              className="min-h-12 w-full whitespace-normal rounded-xl"
              disabled={(data.duplicateDismissals ?? []).some(
                (pair) =>
                  duplicatePairKey(pair.person_a_id, pair.person_b_id) ===
                  duplicatePairKey(keep.id, remove.id),
              )}
              onClick={() => dismiss.mutate()}
            >
              {dismiss.isPending ? "Saving…" : "Not duplicates (keep both)"}
            </Button>
            {dismiss.isError && (
              <p role="alert" className="text-sm text-destructive">
                Could not save this decision. Please try again.
              </p>
            )}
            <h3 className="text-lg font-semibold">Compare details</h3>
            <p className="text-sm leading-6 text-muted-foreground">
              Choose the version to keep. Both portraits and all clan and cultural affiliations are
              preserved. Birth and death details stay together.
            </p>
            {mergeGroups
              .filter(
                (group) =>
                  (group.label !== "Cellphone number" || fields["is_living"] !== false) &&
                  group.keys.some(
                    (key) =>
                      (keep[key] ?? emptyMergeValue(key)) !== (remove[key] ?? emptyMergeValue(key)),
                  ),
              )
              .map((group) => (
                <fieldset key={group.label} className="min-w-0 rounded-xl border border-border p-3">
                  <legend className="px-1 text-sm font-semibold">{group.label}</legend>
                  <div className="grid min-w-0 grid-cols-2 gap-2">
                    {[
                      { person: keep, side: "keep", label: "Kept record" },
                      { person: remove, side: "remove", label: "Duplicate record" },
                    ].map(({ person, side, label }) => (
                      <label
                        key={side}
                        className="min-w-0 cursor-pointer rounded-lg bg-secondary/40 p-2 text-sm wrap-anywhere"
                      >
                        <input
                          type="radio"
                          name={group.label}
                          aria-label={`${group.label}: ${label}`}
                          checked={
                            group.keys.every(
                              (key) => fields[key] === (person[key] ?? emptyMergeValue(key)),
                            ) &&
                            (choices[group.label]
                              ? choices[group.label] === side
                              : side === "keep" ||
                                group.keys.some(
                                  (key) => fields[key] !== (keep[key] ?? emptyMergeValue(key)),
                                ))
                          }
                          onChange={() => {
                            setChoices({ ...choices, [group.label]: side });
                            setConfirmed(false);
                          }}
                        />
                        <span className="ml-1 font-medium">{label}</span>
                        {group.label === "Portrait photo" && (
                          <PersonPortrait
                            name={getPersonDisplayName(person)}
                            photoPath={person.avatar_storage_path}
                            className="my-2 size-16"
                          />
                        )}
                        <span className="mt-2 block whitespace-pre-line">
                          {mergeValue(person, group.label)}
                        </span>
                      </label>
                    ))}
                  </div>
                </fieldset>
              ))}
            <label className="block text-sm font-semibold">
              Combined biography
              <textarea
                aria-label="Combined biography"
                className="mt-2 min-h-36 w-full rounded-xl border border-border bg-card p-3 font-normal"
                value={story ?? combinedBiography(keep, remove)}
                onChange={(event) => {
                  setStory(event.target.value);
                  setConfirmed(false);
                }}
              />
            </label>
            <section
              aria-label="Merge preview"
              className="rounded-xl border border-border bg-secondary/40 p-3 text-sm leading-6"
            >
              <h3 className="font-semibold">Preview & confirm</h3>
              <p>
                Keep:{" "}
                {getPersonDisplayName({
                  full_name: String(fields["full_name"]),
                  surname: String(fields["surname"] ?? ""),
                })}
                . Remove the duplicate record: {getPersonDisplayName(remove)}.
              </p>
              {counts && (
                <p>
                  {counts.connections} connections, {counts.photos} photos / portraits,{" "}
                  {counts.histories} oral histories, {counts.praises} praise recitations and{" "}
                  {counts.events} timeline events linked to the duplicate will be kept or combined.
                  Shared links are counted only once after merging.
                </p>
              )}
              <p>
                Selected birth:{" "}
                {formatHeritageDate({
                  year: fields["birth_year"] as number | null,
                  month: fields["birth_month"] as number | null,
                  day: fields["birth_day"] as number | null,
                  precision: String(fields["birth_precision_code"]),
                }) || "Not recorded"}
                . {fields["is_living"] ? "Living" : "Passed away"}.
              </p>
              <p>
                Conflicting parentage or ancestral links stop the entire merge; nothing is partially
                saved.
              </p>
            </section>
            <label className="flex min-h-12 cursor-pointer items-start gap-3 text-sm leading-6">
              <input
                type="checkbox"
                className="mt-1 size-5 shrink-0"
                checked={confirmed}
                onChange={(event) => setConfirmed(event.target.checked)}
              />
              These two records are the same person. Merge these two records and preserve their
              family memories.
            </label>
            {merge.isError && (
              <p role="alert" className="text-sm leading-6 text-destructive">
                {problem} Nothing was merged.
              </p>
            )}
            <Button
              className="min-h-12 w-full whitespace-normal rounded-xl"
              disabled={!confirmed || merge.isPending}
              onClick={() => merge.mutate()}
            >
              {merge.isPending ? "Merging…" : "Merge these two records"}
            </Button>
          </>
        )}
      </fieldset>
      <DismissedDuplicatePairs data={data} />
    </div>
  );
}
