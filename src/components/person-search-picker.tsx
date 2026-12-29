import { getPersonDisplayName } from "@/lib/heritage-data";
import { useMemo, useRef, useState } from "react";
import { Search, X } from "lucide-react";
import { PersonPortrait } from "@/components/person-portrait";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { FamilyWorkspace } from "@/hooks/use-family-workspace";
import { clanNamesOf, describeLifeYears, type Person } from "@/lib/heritage-data";
import { familyHint, filterPeople, homeVillageOf, type PersonFilter } from "@/lib/person-search";
import { cn } from "@/lib/utils";

// Each row may load a private photo, so a large family is shown in parts.
const SHOWN_AT_ONCE = 50;

const filters: { id: PersonFilter; label: string }[] = [
  { id: "likely", label: "Likely matches" },
  { id: "surname", label: "Same surname" },
  { id: "all", label: "All relatives" },
];

function PersonSummary({ person, hint }: { person: Person; hint: string }) {
  const details = [describeLifeYears(person), homeVillageOf(person), clanNamesOf(person)]
    .filter(Boolean)
    .join(" · ");
  return (
    <>
      <span aria-hidden="true" className="shrink-0">
        <PersonPortrait
          name={getPersonDisplayName(person)}
          photoPath={person.avatar_storage_path}
          className="size-10"
        />
      </span>
      <span className="min-w-0 flex-1 text-left text-sm">
        <span className="block font-semibold wrap-anywhere">{getPersonDisplayName(person)}</span>
        {details && <span className="block text-xs leading-5 wrap-anywhere">{details}</span>}
        {hint && (
          <span className="block text-xs leading-5 text-muted-foreground wrap-anywhere">
            {hint}
          </span>
        )}
      </span>
    </>
  );
}

/**
 * Finds one relative by typing. With `primary`, it looks for the same person entered twice and
 * offers quick filters; without, it offers `choices`, or else everybody on the tree.
 */
export function PersonSearchPicker({
  label,
  data,
  primary,
  choices,
  chosen,
  onChange,
}: {
  label: string;
  data: Pick<FamilyWorkspace, "people" | "parentLinks" | "unions" | "duplicateDismissals">;
  primary?: Person;
  choices?: Person[];
  chosen: Person | undefined;
  /** An empty id when the choice is given up to pick someone else. */
  onChange: (personId: string) => void;
}) {
  const { people, parentLinks, unions, duplicateDismissals } = data;
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<PersonFilter>("likely");
  const [shown, setShown] = useState(SHOWN_AT_ONCE);
  const group = useRef<HTMLDivElement>(null);
  const searchBox = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const found = useMemo(
    () =>
      chosen
        ? []
        : filterPeople({
            people: choices ?? people,
            primary,
            filter,
            search,
            parentLinks,
            unions,
            dismissedPairs: duplicateDismissals,
          }),
    [chosen, choices, people, primary, filter, search, parentLinks, unions, duplicateDismissals],
  );
  const rows = useMemo(
    () =>
      found.slice(0, shown).map((person) => ({
        person,
        hint: familyHint(person.id, people, parentLinks, unions),
      })),
    [found, shown, people, parentLinks, unions],
  );
  const narrow = (change: { search?: string; filter?: PersonFilter }) => {
    if (change.search !== undefined) setSearch(change.search);
    if (change.filter) setFilter(change.filter);
    setShown(SHOWN_AT_ONCE);
    if (list.current) list.current.scrollTop = 0;
  };
  const choose = (personId: string) => {
    onChange(personId);
    // The button just pressed goes away; keep keyboard and screen-reader users in this part.
    group.current?.focus();
  };
  return (
    <div
      ref={group}
      role="group"
      aria-label={label}
      tabIndex={-1}
      className="min-w-0 space-y-3 outline-hidden"
    >
      <p className="text-sm font-semibold">{label}</p>
      {chosen ? (
        <div className="flex min-w-0 items-center gap-3 rounded-xl border-2 border-primary bg-secondary/40 p-3">
          <PersonSummary
            person={chosen}
            hint={familyHint(chosen.id, people, parentLinks, unions)}
          />
          <Button
            type="button"
            variant="outline"
            aria-label={primary ? `Change ${label.toLowerCase()}` : "Change chosen person"}
            className="min-h-12 shrink-0 rounded-xl px-3"
            onClick={() => choose("")}
          >
            Change
          </Button>
        </div>
      ) : (
        <>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              ref={searchBox}
              type="text"
              enterKeyHint="search"
              autoComplete="off"
              aria-label="Search relatives by name, clan, village or year"
              value={search}
              onChange={(event) => narrow({ search: event.target.value })}
              onKeyDown={(event) => {
                // Enter would save the form this is part of.
                if (event.key === "Enter") event.preventDefault();
              }}
              placeholder="Search by name, clan, village, or year…"
              className="h-12 rounded-xl bg-card pl-10 pr-12 text-ellipsis"
            />
            {search && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => {
                  narrow({ search: "" });
                  searchBox.current?.focus();
                }}
                className="absolute right-0 top-0 grid size-12 cursor-pointer place-items-center rounded-xl text-muted-foreground outline-hidden hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
              >
                <X className="size-4" />
              </button>
            )}
          </div>
          {primary && (
            <div role="group" aria-label="Quick filters" className="flex flex-wrap gap-2">
              {filters.map(({ id, label: name }) => (
                <button
                  key={id}
                  type="button"
                  aria-pressed={filter === id}
                  onClick={() => narrow({ filter: id })}
                  className={cn(
                    "min-h-11 cursor-pointer rounded-full border px-3.5 text-sm font-medium outline-hidden transition focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
                    filter === id
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-border bg-card hover:bg-secondary/60",
                  )}
                >
                  {name}
                </button>
              ))}
            </div>
          )}
          <p role="status" className="text-xs text-muted-foreground">
            {found.length > rows.length
              ? `Showing ${rows.length} of ${found.length} relatives`
              : `${found.length} ${found.length === 1 ? "relative" : "relatives"}`}
          </p>
          <div
            ref={list}
            className="max-h-64 overflow-y-auto overscroll-contain rounded-xl border border-border bg-card"
          >
            {found.length === 0 ? (
              <div className="space-y-3 p-4 text-sm leading-6 text-muted-foreground">
                <p>
                  {primary
                    ? "No matching relatives found — try clearing the filter"
                    : "No matching relatives found."}
                </p>
                {primary && filter !== "all" && (
                  <Button
                    type="button"
                    variant="outline"
                    className="min-h-11 rounded-xl"
                    onClick={() => narrow({ filter: "all" })}
                  >
                    Look in all relatives
                  </Button>
                )}
              </div>
            ) : (
              <ul>
                {rows.map(({ person, hint }) => (
                  <li key={person.id} className="border-b border-border last:border-0">
                    <button
                      type="button"
                      onClick={() => choose(person.id)}
                      className="flex min-h-12 w-full min-w-0 cursor-pointer items-center gap-3 px-3 py-2.5 outline-hidden transition hover:bg-secondary/50 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                    >
                      <PersonSummary person={person} hint={hint} />
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {found.length > rows.length && (
              <button
                type="button"
                onClick={() => setShown(shown + SHOWN_AT_ONCE)}
                className="min-h-12 w-full cursor-pointer border-t border-border px-3 text-sm font-semibold text-primary outline-hidden hover:bg-secondary/50 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
              >
                Show more relatives
              </button>
            )}
          </div>
        </>
      )}
    </div>
  );
}
