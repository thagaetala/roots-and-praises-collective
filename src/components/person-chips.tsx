import { getPersonDisplayName } from "@/lib/heritage-data";
import { PersonPortrait } from "@/components/person-portrait";
import type { Person } from "@/lib/heritage-data";

/** Relatives named on a memory; choosing one opens their profile. */
export function PersonChips({
  label,
  people,
  photoPaths,
  onOpenPerson,
}: {
  label: string;
  people: (Pick<Person, "id" | "full_name"> & Partial<Pick<Person, "surname">>)[];
  photoPaths: Record<string, string>;
  onOpenPerson: (personId: string) => void;
}) {
  if (!people.length) return null;
  return (
    <div className="mt-3">
      <p className="text-xs text-muted-foreground">{label}</p>
      <ul aria-label={label} className="mt-1.5 flex flex-wrap gap-1.5">
        {people.map((person) => (
          <li key={person.id} className="max-w-full">
            <button
              type="button"
              onClick={() => onOpenPerson(person.id)}
              aria-label={`See ${getPersonDisplayName(person)}'s profile`}
              className="flex min-h-11 max-w-full cursor-pointer items-center gap-2 rounded-3xl border border-border bg-secondary/60 py-1 pl-1.5 pr-3.5 text-left text-sm font-medium text-foreground outline-hidden transition hover:border-primary/50 hover:bg-secondary focus-visible:ring-2 focus-visible:ring-ring"
            >
              <PersonPortrait
                name={getPersonDisplayName(person)}
                photoPath={photoPaths[person.id] ?? null}
                className="size-8 bg-card text-xs"
              />
              <span className="min-w-0 wrap-anywhere">{getPersonDisplayName(person)}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
