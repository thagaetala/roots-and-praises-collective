import { getPersonDisplayName } from "@/lib/heritage-data";
import { useMemo, useState } from "react";
import { Search, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { useWhoIsWho } from "@/components/who-is-who";
import { describeLifeDates, findByName, pickPeople, type Person } from "@/lib/heritage-data";

// Enough to scroll through; past this, typing part of a name is quicker.
const MOST_SHOWN = 50;

/** Ticks any number of relatives, with a search box for large families. */
export function PeoplePicker({
  id,
  label,
  hint,
  people,
  chosen,
  onChange,
}: {
  id: string;
  label: string;
  hint?: string;
  people: Person[];
  chosen: string[];
  onChange: (personIds: string[]) => void;
}) {
  const [search, setSearch] = useState("");
  const hints = useWhoIsWho();
  const byName = useMemo(
    () =>
      [...people].sort((first, second) =>
        getPersonDisplayName(first).localeCompare(getPersonDisplayName(second)),
      ),
    [people],
  );
  const found = search.trim() ? findByName(byName, search) : byName;
  const remove = (personId: string) => onChange(chosen.filter((other) => other !== personId));
  return (
    <fieldset className="min-w-0 space-y-2" {...(hint ? { "aria-describedby": `${id}-hint` } : {})}>
      <legend className="mb-2 text-sm font-medium leading-none">{label}</legend>
      {people.length === 0 ? (
        <p className="text-sm leading-6 text-muted-foreground">
          Nobody is in the family tree yet. Add people there first, then you can tag them.
        </p>
      ) : (
        <>
          <p role="status" className={chosen.length ? "text-sm" : "sr-only"}>
            {chosen.length
              ? `${chosen.length} ${chosen.length === 1 ? "person" : "people"} chosen:`
              : "Nobody chosen yet"}
          </p>
          {chosen.length > 0 && (
            <ul className="flex flex-wrap gap-2">
              {pickPeople(byName, chosen).map((person) => (
                <li key={person.id} className="max-w-full">
                  <button
                    type="button"
                    onClick={() => remove(person.id)}
                    aria-label={`Take off ${getPersonDisplayName(person)}`}
                    className="flex min-h-11 max-w-full cursor-pointer items-center gap-2 rounded-2xl bg-primary px-3.5 py-1.5 text-left text-sm text-primary-foreground outline-hidden transition hover:bg-primary/90 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                  >
                    <span className="min-w-0 wrap-anywhere">{getPersonDisplayName(person)}</span>
                    <X className="size-4 shrink-0" />
                  </button>
                </li>
              ))}
            </ul>
          )}
          <div className="overflow-hidden rounded-xl border border-input bg-background">
            <div className="relative border-b border-border">
              <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                id={`${id}-search`}
                type="search"
                autoComplete="off"
                aria-label={`Search names: ${label}`}
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                onKeyDown={(event) => {
                  // Enter would save the whole form.
                  if (event.key === "Enter") event.preventDefault();
                }}
                placeholder="Search by name"
                className="h-12 rounded-none border-0 pl-10 shadow-none focus-visible:ring-2 focus-visible:ring-inset"
              />
            </div>
            <ul className="max-h-60 overflow-y-auto overscroll-contain">
              {found.slice(0, MOST_SHOWN).map((person) => {
                const details = [describeLifeDates(person), hints.get(person.id)]
                  .filter(Boolean)
                  .join(" · ");
                return (
                  <li key={person.id} className="border-b border-border last:border-0">
                    <label className="flex min-h-12 cursor-pointer items-center gap-3 px-3 py-2 text-sm hover:bg-secondary/50">
                      <input
                        type="checkbox"
                        checked={chosen.includes(person.id)}
                        onChange={(event) =>
                          event.target.checked
                            ? onChange([...chosen, person.id])
                            : remove(person.id)
                        }
                        className="size-5 shrink-0 accent-primary"
                      />
                      <span className="min-w-0 wrap-anywhere">
                        {getPersonDisplayName(person)}
                        {details && (
                          <span className="block text-xs text-muted-foreground">{details}</span>
                        )}
                      </span>
                    </label>
                  </li>
                );
              })}
              {found.length === 0 && (
                <li className="px-3 py-3 text-sm text-muted-foreground">
                  Nobody in the tree is called “{search.trim()}”.
                </li>
              )}
              {found.length > MOST_SHOWN && (
                <li className="px-3 py-3 text-sm text-muted-foreground">
                  And {found.length - MOST_SHOWN} more. Type part of a name to find them.
                </li>
              )}
            </ul>
          </div>
        </>
      )}
      {hint && (
        <p id={`${id}-hint`} className="text-xs leading-5 text-muted-foreground">
          {hint}
        </p>
      )}
    </fieldset>
  );
}
