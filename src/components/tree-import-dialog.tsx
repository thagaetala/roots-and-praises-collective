import { getPersonDisplayName } from "@/lib/heritage-data";
import { useMutation } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { FormError, controlClass } from "@/components/form-fields";
import { useWhoIsWho } from "@/components/who-is-who";
import { supabase } from "@/integrations/supabase/client";
import {
  findCircularMatches,
  findImportMatches,
  parseTreeImportFile,
  type ReplacementBlocker,
  type TreeImport,
} from "@/lib/tree-import";
import { formatHeritageDate, type Person } from "@/lib/heritage-data";

/** Why an import was refused, in the words the database gives when the family can act on them. */
function importProblem(reason: unknown) {
  const { message = "", code } = (reason ?? {}) as { message?: string; code?: string };
  return message &&
    (reason instanceof Error || /^(22023|23514|42501|P0001)$/.test(code ?? "")) &&
    !/violates|permission denied|failed to fetch/i.test(message)
    ? `${message} Nothing was imported.`
    : "The import could not be saved. Nothing was imported; please check your connection and try again.";
}

const steps = ["Upload file", "Preview & permission", "Import & finish"];
export function TreeImportDialog({
  familyId,
  familyName,
  people,
  parentLinks,
  canReplace,
  replacementBlockers,
  onSaved,
  onClose,
}: {
  familyId: string;
  familyName: string;
  people: Person[];
  parentLinks: { parent_person_id: string; child_person_id: string }[];
  canReplace: boolean;
  /** What a replacement would cut loose; while there is any, only adding is offered. */
  replacementBlockers: ReplacementBlocker[];
  onSaved: () => void;
  onClose: () => void;
}) {
  const [step, setStep] = useState(1);
  const hints = useWhoIsWho();
  const [preview, setPreview] = useState<TreeImport | null>(null);
  const [matches, setMatches] = useState<Record<string, string>>({});
  const [problem, setProblem] = useState("");
  const [reading, setReading] = useState(false);
  const [fileName, setFileName] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [replace, setReplace] = useState(false);
  const [typedName, setTypedName] = useState("");
  const [createMissingPlaceholders, setCreateMissingPlaceholders] = useState(true);
  const selectedFile = useRef<File | undefined>(undefined);
  const namespace = useRef<string>("");
  const readId = useRef(0);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus();
  }, [step]);
  const suggestions = useMemo(
    () => (preview ? findImportMatches(preview.persons, people) : []),
    [preview, people],
  );
  const incoming = new Map(preview?.persons.map((person) => [person.ref, person]));
  // Which saved relative each person in the file becomes, both already imported and chosen here.
  const linked: Record<string, string> = {};
  for (const { ref, matches: candidates, exactUid } of suggestions) {
    const id = exactUid ? candidates[0]?.id : matches[ref];
    if (id) linked[ref] = id;
  }
  const circular =
    preview && !replace ? findCircularMatches(preview.relationships, linked, parentLinks) : [];
  const circularChoices = circular.filter((ref) => matches[ref]);
  const nameOf = (ref: string) => getPersonDisplayName(incoming.get(ref) ?? { full_name: "" });
  const savedName = (id: string | undefined) =>
    getPersonDisplayName(
      people.find((person) => person.id === id) ?? { full_name: "Family member" },
    ) ?? "";
  const relativesInFile = (ref: string) => {
    const links =
      preview?.relationships.filter((link) => link.relationship_type === "parent") ?? [];
    const parents = links.filter((link) => link.to === ref).map((link) => nameOf(link.from));
    const children = links.filter((link) => link.from === ref).map((link) => nameOf(link.to));
    return [
      parents.length && `child of ${parents.join(" and ")}`,
      children.length &&
        `parent of ${children.slice(0, 3).join(", ")}${children.length > 3 ? ` and ${children.length - 3} more` : ""}`,
    ]
      .filter(Boolean)
      .join("; ");
  };
  const eligible =
    !!preview &&
    confirmed &&
    circular.length === 0 &&
    (!replace ||
      (canReplace && people.length > 0 && !replacementBlockers.length && typedName === familyName));
  const mutation = useMutation({
    mutationFn: async () => {
      if (!preview || !eligible) throw new Error("Review and confirm the import first.");
      const persons = preview.persons.map((person) => ({
        ...person,
        ...(!replace && linked[person.ref] ? { existing_person_id: linked[person.ref] } : {}),
      }));
      const { data, error } = await supabase.rpc("import_family_tree", {
        p_family_id: familyId,
        p_persons: persons,
        p_relationships: preview.relationships,
        p_replace_existing: replace,
      });
      if (error) throw error;
      return data as { added: number; reused: number; parent_links: number; unions: number };
    },
    onSuccess: onSaved,
    onError: (error) => setProblem(importProblem(error)),
  });
  const choose = async (file: File | undefined, placeholders = createMissingPlaceholders) => {
    if (selectedFile.current !== file) namespace.current = crypto.randomUUID();
    selectedFile.current = file;
    const current = ++readId.current;
    setPreview(null);
    setProblem("");
    setMatches({});
    setConfirmed(false);
    setReplace(false);
    setTypedName("");
    setReading(false);
    setFileName(file?.name ?? "");
    if (!file) return;
    if (!/\.(ged|gedcom|csv|xlsx)$/i.test(file.name)) {
      setProblem("Choose a .ged, .gedcom, .csv or .xlsx file.");
      return;
    }
    if (file.size > 15_000_000) {
      setProblem("Choose an import file no larger than 15 MB.");
      return;
    }
    setReading(true);
    try {
      const parsed = await parseTreeImportFile(file, {
        createMissingPlaceholders: placeholders,
        namespace: namespace.current,
      });
      if (current !== readId.current) return;
      if (!parsed.persons.length) throw new Error("No people were found in this file.");
      setPreview(parsed);
    } catch (error) {
      if (current === readId.current)
        setProblem(error instanceof Error ? error.message : "This file could not be read.");
    } finally {
      if (current === readId.current) setReading(false);
    }
  };
  const parentCount =
    preview?.relationships.filter((link) => link.relationship_type === "parent").length ?? 0;
  const unionCount =
    preview?.relationships.filter((link) => link.relationship_type === "spouse").length ?? 0;
  const notesCount =
    preview?.persons.filter(
      (person) => person.biography || person.birth_place || person.resting_place,
    ).length ?? 0;
  return (
    <form
      className="min-w-0 space-y-5"
      onSubmit={(event) => {
        event.preventDefault();
        if (step === 1 && preview && !reading) setStep(2);
        else if (step === 2 && eligible) setStep(3);
        else if (step === 3 && eligible && !mutation.isPending && !mutation.isSuccess) {
          setProblem("");
          mutation.mutate();
        }
      }}
    >
      <ol
        aria-label="Import steps"
        className="grid grid-cols-[repeat(3,minmax(0,1fr))] gap-2 text-xs"
      >
        {steps.map((label, index) => (
          <li
            key={label}
            aria-current={step === index + 1 ? "step" : undefined}
            className={`min-w-0 rounded-xl p-3 ${step === index + 1 ? "bg-primary text-primary-foreground" : "bg-secondary text-secondary-foreground"}`}
          >
            <span className="block font-semibold">Step {index + 1}</span>
            {["Upload", "Preview", "Finish"][index]}
          </li>
        ))}
      </ol>
      <h3 ref={heading} tabIndex={-1} className="text-lg font-semibold outline-hidden">
        Step {step} — {steps[step - 1]}
      </h3>
      {step === 1 && (
        <>
          <p className="rounded-xl bg-secondary/60 p-4 text-sm leading-6 text-secondary-foreground">
            In MyHeritage: Family tree → Manage trees → Export to GEDCOM. Photos stay in MyHeritage
            and can be uploaded separately under Photos & voices.
          </p>
          <p className="text-sm leading-6 text-muted-foreground">
            Choose MyHeritage (.ged), Excel (.xlsx), or CSV (.csv). Excel reads the first worksheet
            only. Your file is read on this device. Only reviewed relatives and connections are sent
            to your private family space. Up to 15 MB, 1,500 relatives and 4,000 connections.
          </p>
          <a
            href="/downloads/setlogo-tree-template.csv"
            download="setlogo-tree-template.csv"
            className="inline-flex min-h-12 items-center text-sm font-medium text-primary underline underline-offset-4"
          >
            Download Excel-ready CSV template
          </a>
          <div className="min-w-0 space-y-2">
            <Label htmlFor="tree-import-file">
              Family tree file (.ged, .gedcom, .csv or .xlsx)
            </Label>
            <Input
              id="tree-import-file"
              type="file"
              accept=".ged,.gedcom,.csv,.xlsx"
              onChange={(event) => void choose(event.currentTarget.files?.[0])}
              className="h-auto min-h-12 min-w-0 rounded-xl py-3"
            />
          </div>
          {/\.(csv|xlsx)$/i.test(fileName) && (
            <div className="space-y-2 rounded-xl border border-border p-3 text-sm leading-6">
              <label className="flex min-h-12 cursor-pointer items-start gap-3 py-3">
                <input
                  type="checkbox"
                  checked={createMissingPlaceholders}
                  onChange={(event) => {
                    setCreateMissingPlaceholders(event.target.checked);
                    void choose(selectedFile.current, event.target.checked);
                  }}
                  className="mt-1 size-5 shrink-0 accent-primary"
                />
                <span>
                  Create placeholder relatives for named parents or spouses missing from this
                  spreadsheet
                </span>
              </label>
              <p>
                Placeholders contain only the supplied name and need family review. Duplicate names
                are never guessed. Cultural columns are kept as labelled notes in each person’s
                story, not as clan profiles. The template’s three examples are fictional; replace
                them with your own relatives.
              </p>
            </div>
          )}
          {reading && <p role="status">Reading your family tree…</p>}
          {preview && (
            <p role="status" className="wrap-anywhere">
              {fileName} · {preview.persons.length} relatives ready to review
            </p>
          )}
          <Button type="submit" disabled={!preview || reading} className="h-12 w-full rounded-xl">
            Continue to preview
          </Button>
        </>
      )}
      {step === 2 && preview && (
        <>
          <dl className="grid grid-cols-[repeat(2,minmax(0,1fr))] gap-2">
            {[
              ["Relatives", preview.persons.length],
              ["Unions / Marriages", unionCount],
              ["Parent-child connections", parentCount],
              ["Relatives with notes / places", notesCount],
              ["Warnings", preview.warnings.length],
              ["Placeholder relatives", preview.placeholderCount ?? 0],
            ].map(([label, count]) => (
              <div key={label} className="min-w-0 rounded-xl bg-secondary/50 p-3">
                <dt className="text-sm">{label}</dt>
                <dd className="text-xl font-semibold">{count}</dd>
              </div>
            ))}
          </dl>
          <section aria-label="Relatives preview">
            <h4 className="font-semibold">A sample of your relatives</h4>
            <p className="mt-1 text-sm text-muted-foreground">
              Showing the first {Math.min(8, preview.persons.length)} of {preview.persons.length}.
              Check names, dates and places before continuing.
            </p>
            <ul className="mt-3 space-y-3">
              {preview.persons.slice(0, 8).map((person) => (
                <li
                  key={person.ref}
                  className="min-w-0 rounded-xl border border-border p-3 text-sm leading-6 wrap-anywhere"
                >
                  <p className="font-semibold">{getPersonDisplayName(person)}</p>
                  {person.married_surname && <p>Married surname: {person.married_surname}</p>}
                  {(["birth", "death"] as const).map((kind) => {
                    const date = formatHeritageDate({
                      year: person[`${kind}_year`],
                      month: person[`${kind}_month`],
                      day: person[`${kind}_day`],
                      precision: person[`${kind}_precision_code`],
                    });
                    return date ? (
                      <p key={kind}>
                        {kind === "birth" ? "Born" : "Passed away"}: {date}
                      </p>
                    ) : null;
                  })}
                  {person.birth_place && <p>Birthplace: {person.birth_place}</p>}
                  {person.resting_place && <p>Resting place: {person.resting_place}</p>}
                  {person.biography && <p className="whitespace-pre-line">{person.biography}</p>}
                </li>
              ))}
            </ul>
          </section>
          {preview.warnings.length > 0 && (
            <section
              aria-label="Import warnings"
              className="rounded-xl border border-border bg-secondary/40 p-4 text-sm leading-6"
            >
              <h4 className="font-semibold">Please review {preview.warnings.length} warnings</h4>
              <ul className="mt-2 max-h-48 list-disc space-y-2 overflow-y-auto pl-5 wrap-anywhere">
                {preview.warnings.map((warning, index) => (
                  <li key={index}>{warning}</li>
                ))}
              </ul>
            </section>
          )}
          {canReplace && people.length > 0 && replacementBlockers.length > 0 && (
            <section
              aria-label="Replacing this tree"
              className="space-y-2 rounded-xl border border-border bg-secondary/40 p-4 text-sm leading-6 wrap-anywhere"
            >
              <h4 className="font-semibold">This import will add to your tree</h4>
              <p>Your current tree can’t be replaced, because these details would be lost:</p>
              <ul className="list-disc space-y-1 pl-5">
                {replacementBlockers.map(({ label, names }) => (
                  <li key={label}>
                    {label}: {names.slice(0, 5).join(", ")}
                    {names.length > 5 && ` and ${names.length - 5} more`}
                  </li>
                ))}
              </ul>
              {suggestions.length > 0 && (
                <p>
                  To avoid adding anyone twice, link the people listed below who are already in your
                  tree.
                </p>
              )}
            </section>
          )}
          {canReplace && people.length > 0 && replacementBlockers.length === 0 && (
            <div className="space-y-3 rounded-xl border border-destructive/30 p-4 text-sm leading-6">
              <label className="flex min-h-12 cursor-pointer items-start gap-3 py-3">
                <input
                  type="checkbox"
                  checked={replace}
                  onChange={(event) => {
                    setReplace(event.target.checked);
                    setConfirmed(false);
                  }}
                  className="mt-1 size-5 shrink-0 accent-primary"
                />
                <span>Replace current test tree with this import</span>
              </label>
              {replace && (
                <>
                  <p>
                    This removes existing people, parent links and partnerships. Media, clan
                    profiles and praise poetry are kept untouched.
                  </p>
                  <Label htmlFor="import-family-name">
                    Type {familyName} to confirm replacement
                  </Label>
                  <Input
                    id="import-family-name"
                    value={typedName}
                    onChange={(event) => {
                      setTypedName(event.target.value);
                      setConfirmed(false);
                    }}
                    className="h-12 rounded-xl"
                  />
                </>
              )}
            </div>
          )}
          {!replace && suggestions.length > 0 && (
            <section className="space-y-3">
              <h4 className="font-semibold">People who may already be here</h4>
              <p className="text-sm leading-6 text-muted-foreground">
                Similar names are suggestions, never automatic merges. Names often repeat in a
                family, so check the parents and children: link only someone who is the same person,
                and leave a grandparent, uncle or cousin with the same name on “Add as new”.
                Already-imported _UID records are skipped as new relatives and reused for
                connections without overwriting saved details.
              </p>
              {suggestions.map(({ ref, matches: candidates, exactUid }) => (
                <div key={ref} className="min-w-0 space-y-2 wrap-anywhere">
                  <Label htmlFor={`match-${ref}`}>
                    {getPersonDisplayName(incoming.get(ref) ?? { full_name: "" })} ·{" "}
                    {incoming.get(ref)?.birth_year ?? "year unknown"}
                  </Label>
                  {!exactUid && relativesInFile(ref) && (
                    <p id={`match-family-${ref}`} className="text-sm text-muted-foreground">
                      In your file: {relativesInFile(ref)}
                    </p>
                  )}
                  {exactUid ? (
                    <p className="text-sm">
                      Skip already-imported _UID · reuse the existing relative for connections.
                    </p>
                  ) : (
                    <select
                      id={`match-${ref}`}
                      value={matches[ref] ?? ""}
                      aria-invalid={circularChoices.includes(ref) || undefined}
                      aria-describedby={relativesInFile(ref) ? `match-family-${ref}` : undefined}
                      className={`${controlClass} min-h-12 min-w-0 w-full`}
                      onChange={(event) => {
                        setConfirmed(false);
                        setMatches({ ...matches, [ref]: event.target.value });
                      }}
                    >
                      <option value="">Add as new</option>
                      {candidates.map((person) => {
                        const taken = Object.keys(linked).find(
                          (other) => other !== ref && linked[other] === person.id,
                        );
                        return (
                          <option key={person.id} value={person.id} disabled={!!taken}>
                            Link to existing: {getPersonDisplayName(person)} ·{" "}
                            {person.birth_year ?? "year unknown"}
                            {hints.has(person.id) && ` · ${hints.get(person.id)}`}
                            {taken && ` (already linked to ${nameOf(taken)})`}
                          </option>
                        );
                      })}
                    </select>
                  )}
                </div>
              ))}
            </section>
          )}
          {circular.length > 0 && (
            <div
              role="alert"
              className="space-y-2 rounded-xl border border-destructive/40 p-4 text-sm leading-6 wrap-anywhere"
            >
              <p className="font-semibold">
                These links would make someone their own parent or grandparent
              </p>
              <ul className="list-disc space-y-1 pl-5">
                {circular.map((ref) => (
                  <li key={ref}>
                    {nameOf(ref)} in your file → {savedName(linked[ref])} in your tree
                  </li>
                ))}
              </ul>
              <p>
                {circularChoices.length > 0
                  ? "Set the one that is a different person back to “Add as new” above."
                  : "Your file and your tree disagree about who is the parent. Correct the parent link in your tree, then import again."}
              </p>
            </div>
          )}
          <label className="flex min-h-12 cursor-pointer items-start gap-3 py-3 text-sm leading-6">
            <input
              type="checkbox"
              checked={confirmed}
              onChange={(event) => setConfirmed(event.target.checked)}
              className="mt-1 size-5 shrink-0 accent-primary"
            />
            <span>
              I reviewed these relatives and warnings and have permission to preserve living
              relatives’ details, including the required permission for children, in this private
              family space.
            </span>
          </label>
          <div className="grid grid-cols-[minmax(0,1fr)] gap-2 sm:grid-cols-2">
            <Button
              type="button"
              variant="outline"
              className="h-12 rounded-xl"
              onClick={() => {
                setProblem("");
                setStep(1);
              }}
            >
              Back to upload
            </Button>
            <Button type="submit" disabled={!eligible} className="h-12 rounded-xl">
              Continue to import
            </Button>
          </div>
        </>
      )}
      {step === 3 && preview && (
        <>
          {mutation.isSuccess ? (
            <>
              <p role="status" className="rounded-xl bg-secondary p-4 font-semibold">
                Imported {mutation.data.added} relatives and{" "}
                {mutation.data.parent_links + mutation.data.unions} connections
              </p>
              <p className="text-sm leading-6">
                {mutation.data.reused} existing relatives reused without changing their details.
                Your tree has been refreshed; open a relative to check their story.
              </p>
              <Button type="button" className="h-12 w-full rounded-xl" onClick={onClose}>
                View family tree
              </Button>
            </>
          ) : (
            <>
              <p className="text-sm leading-6">
                Ready to {replace ? "replace the current tree with" : "add"}{" "}
                {preview.persons.length} reviewed relatives and {preview.relationships.length}{" "}
                connections in the {familyName} family space. Existing identifiers or selected
                matches will be reused. Nothing is saved until you choose the button below.
              </p>
              {mutation.isPending && (
                <p role="status">Importing your family tree… Please keep this window open.</p>
              )}
              <div className="grid grid-cols-[minmax(0,1fr)] gap-2 sm:grid-cols-2">
                <Button
                  type="button"
                  variant="outline"
                  disabled={mutation.isPending}
                  className="h-12 rounded-xl"
                  onClick={() => {
                    setProblem("");
                    setStep(2);
                  }}
                >
                  Back to preview
                </Button>
                <Button
                  type="submit"
                  disabled={!eligible || mutation.isPending}
                  className="h-auto min-h-12 whitespace-normal rounded-xl"
                >
                  {mutation.isPending
                    ? "Importing…"
                    : replace
                      ? "Replace family tree"
                      : "Import into this family"}
                </Button>
              </div>
            </>
          )}
        </>
      )}
      <FormError message={problem} />
    </form>
  );
}
