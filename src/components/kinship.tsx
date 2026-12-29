import { useState } from "react";
import { ChevronRight, HeartHandshake } from "lucide-react";
import { YouBadge } from "@/components/my-place";
import { PersonPortrait } from "@/components/person-portrait";
import { Button } from "@/components/ui/button";
import {
  describeLifeDates,
  getPersonDisplayName,
  kinshipStepWord,
  type Kinship,
  type Person,
} from "@/lib/heritage-data";

export function KinshipLabel({ kinship }: { kinship: Kinship }) {
  return (
    <p className="mt-2 inline-flex max-w-full items-start gap-1.5 rounded-2xl bg-accent px-3 py-1 text-sm font-semibold leading-5 text-accent-foreground wrap-anywhere">
      <HeartHandshake className="mt-0.5 size-4 shrink-0" aria-hidden />
      <span className="min-w-0">{kinship.label}</span>
    </p>
  );
}

/** The relatives who connect someone to the signed-in person, each opening their own profile. */
export function KinshipPath({
  kinship,
  people,
  onOpenPerson,
}: {
  kinship: Kinship;
  people: Person[];
  onOpenPerson: (personId: string) => void;
}) {
  const [open, setOpen] = useState(kinship.distant);
  // One step has nobody in between.
  if (kinship.path.length < 2) return null;
  const personOf = (id: string) => people.find((person) => person.id === id);
  const stop = "flex min-h-11 max-w-full flex-col justify-center rounded-2xl border px-3 py-1.5";
  return (
    <div className="mt-3">
      <Button
        variant="ghost"
        className="h-11 rounded-xl px-3 text-primary"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        {open ? "Hide path" : "See path"}
        <ChevronRight className={open ? "rotate-90 transition" : "transition"} />
      </Button>
      {open && (
        <ol aria-label="How you are related" className="mt-1 flex flex-wrap items-center gap-1.5">
          <li>
            <button
              type="button"
              onClick={() => onOpenPerson(kinship.fromId)}
              className={`${stop} cursor-pointer border-border bg-card text-sm font-semibold outline-hidden transition hover:border-primary/50 focus-visible:ring-2 focus-visible:ring-ring`}
            >
              You
            </button>
          </li>
          {kinship.path.map((step, index) => {
            const person = personOf(step.personId);
            const words = (
              <>
                <span className="text-sm font-semibold leading-5 wrap-anywhere">
                  {getPersonDisplayName(person ?? { full_name: "Family member" })}
                </span>
                <span className="text-xs text-muted-foreground">
                  {kinshipStepWord(step, person?.gender ?? "")}
                </span>
              </>
            );
            return (
              <li key={step.personId} className="flex max-w-full min-w-0 items-center gap-1.5">
                <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                {index === kinship.path.length - 1 ? (
                  <span aria-current="true" className={`${stop} border-primary bg-secondary`}>
                    {words}
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => onOpenPerson(step.personId)}
                    className={`${stop} min-w-0 cursor-pointer border-border bg-card text-left outline-hidden transition hover:border-primary/50 focus-visible:ring-2 focus-visible:ring-ring`}
                  >
                    {words}
                  </button>
                )}
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}

const generationTitle = (generation: number) =>
  generation === 1
    ? "Your parents"
    : generation === 2
      ? "Your grandparents"
      : generation === 3
        ? "Your great-grandparents"
        : `Your ${generation - 2}× great-grandparents`;

/** The signed-in person's own line for the Focus view, one generation after another. */
export function AncestorLine({
  me,
  people,
  searching,
  generations,
  photoPaths,
  onOpenPerson,
}: {
  me: Person;
  /** Whom to list: everyone in the line, or those a search found. */
  people: Person[];
  searching: boolean;
  /** How many generations up each ancestor is. */
  generations: Map<string, number>;
  photoPaths: Record<string, string>;
  onOpenPerson: (personId: string) => void;
}) {
  const rows = [
    { title: "You", people: people.filter((person) => person.id === me.id) },
    ...[...new Set(generations.values())]
      .sort((one, other) => one - other)
      .map((generation) => ({
        title: generationTitle(generation),
        people: people.filter((person) => generations.get(person.id) === generation),
      })),
  ].filter((row) => row.people.length);
  return (
    <div className="mx-auto w-full max-w-xl space-y-6 wrap-anywhere">
      {rows.map((row) => (
        <section key={row.title} aria-label={row.title}>
          <h3 className="mb-2 text-base font-semibold">{row.title}</h3>
          <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {row.people.map((person) => {
              const isMe = person.id === me.id;
              const dates = describeLifeDates(person);
              return (
                <li key={person.id} className="min-w-0">
                  <button
                    type="button"
                    onClick={() => onOpenPerson(person.id)}
                    className="grid h-full min-h-20 w-full cursor-pointer grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-2xl border-2 border-primary/40 bg-card p-3 text-left outline-hidden transition-colors hover:border-primary hover:bg-secondary/50 focus-visible:ring-3 focus-visible:ring-ring"
                  >
                    <PersonPortrait
                      name={getPersonDisplayName(person)}
                      photoPath={photoPaths[person.id] ?? null}
                      className="size-14 text-base"
                    />
                    <span className="min-w-0">
                      <span className="block text-lg font-semibold leading-tight">
                        {getPersonDisplayName(person)}
                      </span>
                      {dates && <span className="mt-0.5 block text-sm">{dates}</span>}
                      {isMe && <YouBadge className="mt-1" />}
                    </span>
                    <ChevronRight className="size-6 text-primary" />
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
      {!searching && generations.size === 0 && (
        <p className="rounded-2xl border border-dashed border-primary/40 px-4 py-3 text-base leading-6">
          Your parents have not been added to the tree yet.
        </p>
      )}
    </div>
  );
}
