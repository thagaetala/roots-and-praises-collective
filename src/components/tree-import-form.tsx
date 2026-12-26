import { useMutation } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { FormError, controlClass } from "@/components/form-fields";
import { supabase } from "@/integrations/supabase/client";
import { findImportMatches, parseTreeImport, type TreeImport } from "@/lib/tree-import";
import type { Person } from "@/lib/heritage-data";

export function TreeImportForm({
  familyId,
  familyName,
  people,
  canReplace,
  onSaved,
}: {
  familyId: string;
  familyName: string;
  people: Person[];
  canReplace: boolean;
  onSaved: () => void;
}) {
  const [preview, setPreview] = useState<TreeImport | null>(null);
  const [matches, setMatches] = useState<Record<string, string>>({});
  const [problem, setProblem] = useState("");
  const [reading, setReading] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [replace, setReplace] = useState(false);
  const [typedName, setTypedName] = useState("");
  const readId = useRef(0);
  const mutation = useMutation({
    mutationFn: async () => {
      if (!preview || !confirmed || (replace && (!canReplace || typedName !== familyName)))
        throw new Error("Review and confirm the import first.");
      const persons = preview.persons.map((person) => ({
        ...person,
        ...(!replace && matches[person.ref] ? { existing_person_id: matches[person.ref] } : {}),
      }));
      const { error } = await supabase.rpc("import_family_tree", {
        p_family_id: familyId,
        p_persons: persons,
        p_relationships: preview.relationships,
        p_replace_existing: replace,
      });
      if (error) throw error;
    },
    onSuccess: onSaved,
    onError: (error) =>
      setProblem(
        error instanceof Error
          ? error.message
          : "The import could not be saved. Nothing was imported; please try again.",
      ),
  });
  const choose = async (file: File | undefined) => {
    const current = ++readId.current;
    setPreview(null);
    setProblem("");
    setMatches({});
    setConfirmed(false);
    if (!file) return;
    if (file.size > 10_000_000) {
      setProblem("Choose an import file smaller than 10 MB.");
      return;
    }
    setReading(true);
    try {
      const text = await file.text();
      if (current !== readId.current) return;
      const parsed = parseTreeImport(text, file.name);
      if (!parsed.persons.length) throw new Error("No people were found in this file.");
      setPreview(parsed);
    } catch (error) {
      if (current === readId.current)
        setProblem(error instanceof Error ? error.message : "This file could not be read.");
    } finally {
      if (current === readId.current) setReading(false);
    }
  };
  const suggestions = preview ? findImportMatches(preview.persons, people) : [];
  return (
    <form
      className="space-y-5"
      onSubmit={(event) => {
        event.preventDefault();
        setProblem("");
        mutation.mutate();
      }}
    >
      <p className="rounded-xl bg-secondary/60 p-4 text-sm leading-6 text-secondary-foreground">
        Choose a UTF-8 MyHeritage GEDCOM or Setlogo CSV. Review the names and warnings before
        saving. Your file is read on this device; only the reviewed people and connections are sent
        to your private family space. No photos are imported.
      </p>
      <a
        href="/downloads/setlogo-tree-template.csv"
        download="setlogo-tree-template.csv"
        className="inline-flex min-h-11 items-center text-sm font-medium text-primary underline underline-offset-4"
      >
        Download CSV template
      </a>
      <div className="space-y-2">
        <Label htmlFor="tree-import-file">Family tree file (.ged or .csv)</Label>
        <Input
          id="tree-import-file"
          type="file"
          accept=".ged,.gedcom,.csv"
          disabled={mutation.isPending}
          onChange={(event) => void choose(event.currentTarget.files?.[0])}
          className="h-auto rounded-xl py-3"
        />
      </div>
      {reading && <p role="status">Reading your family tree…</p>}
      {preview && (
        <>
          <p role="status" className="font-semibold">
            {preview.persons.length} people · {preview.relationships.length} connections ready to
            review
          </p>
          <details className="rounded-xl border border-border p-4" open>
            <summary className="cursor-pointer font-medium">People in this file</summary>
            <ul className="mt-3 max-h-56 space-y-2 overflow-y-auto text-sm">
              {preview.persons.map((person) => (
                <li key={person.ref} className="wrap-anywhere">
                  {person.full_name}
                  {person.birth_year !== null ? ` · born ${person.birth_year}` : ""}
                  {person.married_surname ? ` · married surname ${person.married_surname}` : ""}
                </li>
              ))}
            </ul>
          </details>
          {preview.warnings.length > 0 && (
            <section
              aria-label="Import warnings"
              className="rounded-xl border border-border bg-secondary/40 p-4 text-sm leading-6"
            >
              <p className="font-semibold">Please review {preview.warnings.length} warnings</p>
              <ul className="mt-2 max-h-48 list-disc space-y-2 overflow-y-auto pl-5">
                {preview.warnings.map((warning, index) => (
                  <li key={index}>{warning}</li>
                ))}
              </ul>
            </section>
          )}
          {!replace && suggestions.length > 0 && (
            <section className="space-y-3">
              <h3 className="font-semibold">People who may already be here</h3>
              <p className="text-sm leading-6 text-muted-foreground">
                Matching names are suggestions only. A saved import identifier is reused
                automatically, without overwriting that person’s details.
              </p>
              {suggestions.map(({ ref, matches: candidates, exactUid }) => (
                <div key={ref} className="space-y-2">
                  <Label htmlFor={`match-${ref}`}>
                    {preview.persons.find((person) => person.ref === ref)?.full_name}
                  </Label>
                  {exactUid ? (
                    <p className="text-sm">
                      Already imported · the saved identifier will reuse{" "}
                      {
                        candidates.find(
                          (person) =>
                            person.gedcom_uid ===
                            preview.persons.find((entry) => entry.ref === ref)?.gedcom_uid,
                        )?.full_name
                      }{" "}
                      without changing their saved details.
                    </p>
                  ) : (
                    <select
                      id={`match-${ref}`}
                      value={matches[ref] ?? ""}
                      disabled={mutation.isPending}
                      className={controlClass}
                      onChange={(event) => {
                        setConfirmed(false);
                        setMatches({ ...matches, [ref]: event.target.value });
                      }}
                    >
                      <option value="">Add as a new person</option>
                      {candidates.map((person) => (
                        <option key={person.id} value={person.id}>
                          {person.full_name} · {person.birth_year ?? "year unknown"}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              ))}
            </section>
          )}
          {canReplace && (
            <div className="space-y-3 rounded-xl border border-destructive/30 p-4 text-sm leading-6">
              <label className="flex items-start gap-3">
                <input
                  type="checkbox"
                  checked={replace}
                  disabled={mutation.isPending}
                  onChange={(event) => {
                    setReplace(event.target.checked);
                    setConfirmed(false);
                  }}
                  className="mt-1 size-4 shrink-0 accent-primary"
                />
                <span>Replace this family’s tree instead of adding to it</span>
              </label>
              {replace && (
                <>
                  <p>
                    This removes existing people, parent links and partnerships. Records linked to
                    memories, portraits or identities block replacement to prevent data loss. Import
                    into a new family to keep the old tree intact.
                  </p>
                  <Label htmlFor="import-family-name">
                    Type {familyName} to confirm replacement
                  </Label>
                  <Input
                    id="import-family-name"
                    value={typedName}
                    disabled={mutation.isPending}
                    onChange={(event) => setTypedName(event.target.value)}
                    className="h-12 rounded-xl"
                  />
                </>
              )}
            </div>
          )}
          <label className="flex items-start gap-3 text-sm leading-6">
            <input
              type="checkbox"
              checked={confirmed}
              disabled={mutation.isPending}
              onChange={(event) => setConfirmed(event.target.checked)}
              className="mt-1 size-4 shrink-0 accent-primary"
            />
            <span>
              I reviewed these people and warnings and have permission to preserve the living
              relatives’ details in this family space.
            </span>
          </label>
          <Button
            type="submit"
            disabled={!confirmed || mutation.isPending || (replace && typedName !== familyName)}
            className="h-12 w-full rounded-xl"
          >
            {mutation.isPending
              ? "Importing your family tree…"
              : replace
                ? "Replace family tree"
                : "Import into this family"}
          </Button>
        </>
      )}
      <FormError message={problem} />
    </form>
  );
}
