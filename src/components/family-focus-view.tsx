import { getPersonDisplayName } from "@/lib/heritage-data";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { CalendarDays, ChevronRight, MapPin, PencilLine, Plus, UserRound } from "lucide-react";
import { YouBadge } from "@/components/my-place";
import { PersonPortrait } from "@/components/person-portrait";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  describeUnion,
  labelOf,
  noLookups,
  useHeritageLookups,
} from "@/hooks/use-heritage-lookups";
import {
  clanNamesOf,
  describeLifeDates,
  focusFamily,
  relationWord,
  type FamilyGraph,
  type FamilyUnion,
  type ParentLink,
  type Person,
} from "@/lib/heritage-data";

/**
 * One person at a time with the people closest to them: parents above, partners beside and
 * children below. Choosing any of them moves the view to that person.
 */
export function FamilyFocusView({
  person,
  people,
  parentLinks,
  graph,
  photoPaths,
  generation,
  editable,
  myPersonId,
  onFocus,
  onOpenPerson,
  onEditPerson,
  onAddRelative,
}: {
  person: Person;
  people: Person[];
  parentLinks: ParentLink[];
  graph: FamilyGraph<FamilyUnion>;
  photoPaths: Record<string, string>;
  /** Which generation this person belongs to, such as "Generation 2 of 4". */
  generation: string;
  editable: boolean;
  /** The signed-in person's own place on the tree. */
  myPersonId?: string | undefined;
  onFocus: (personId: string) => void;
  onOpenPerson: (person: Person) => void;
  onEditPerson: (person: Person) => void;
  /** `unionId` is the partnership that is showing. */
  onAddRelative: (person: Person, unionId?: string) => void;
}) {
  const { data: lookups = noLookups } = useHeritageLookups();
  const [trail, setTrail] = useState({ at: person.id, from: "" });
  if (trail.at !== person.id) setTrail({ at: person.id, from: trail.at });
  const [chosenUnion, setChosenUnion] = useState({ person: "", union: "" });
  const name = useRef<HTMLHeadingElement>(null);
  const tapped = useRef(false);

  // After choosing a relative, bring them to the middle and have a screen reader say who it is.
  useEffect(() => {
    if (!tapped.current) return;
    tapped.current = false;
    name.current?.focus({ preventScroll: true });
    name.current?.scrollIntoView({ block: "center" });
  }, [person.id]);

  const personById = new Map(people.map((item) => [item.id, item]));
  const pick = (ids: string[]) => ids.flatMap((id) => personById.get(id) ?? []);
  const { parents, unions, otherChildren } = focusFamily(graph, person.id);
  // Coming from a partner or child opens the partnership they belong to.
  const shown =
    unions.find(
      ({ union }) => chosenUnion.person === person.id && union.id === chosenUnion.union,
    ) ??
    unions.find(
      ({ partners, children }) => partners.includes(trail.from) || children.includes(trail.from),
    ) ??
    unions.find(({ union }) => union.status_code === "current") ??
    unions[0];
  const partnerNames = (ids: string[]) =>
    pick(ids)
      .map((partner) => getPersonDisplayName(partner))
      .join(" & ") || "Partner not recorded";
  const parentageOf = (parentId: string, childId: string) => {
    const code = parentLinks.find(
      (link) => link.parent_person_id === parentId && link.child_person_id === childId,
    )?.parentage_type_code;
    return code && code !== "biological" ? labelOf(lookups.parentage_types, code) : "";
  };
  const move = (id: string) => {
    tapped.current = true;
    onFocus(id);
  };
  const card = (relative: Person, relation: string) => (
    <RelativeCard
      key={relative.id}
      person={relative}
      relation={relation}
      photoPath={photoPaths[relative.id] ?? null}
      isMe={relative.id === myPersonId}
      onSelect={() => move(relative.id)}
    />
  );
  const childCards = (ids: string[]) =>
    pick(ids).map((child) =>
      card(
        child,
        [relationWord("children", child.gender), parentageOf(person.id, child.id)]
          .filter(Boolean)
          .join(" · "),
      ),
    );
  const partnerDetails = ({ union, partners }: (typeof unions)[number]) => (
    <>
      <p className="text-sm leading-6 text-foreground">{describeUnion(union, lookups)}</p>
      {partners.length ? (
        <ul className="mt-2 space-y-2">
          {pick(partners).map((partner) => card(partner, relationWord("partners", partner.gender)))}
        </ul>
      ) : (
        <Nobody>Their partner’s name has not been recorded.</Nobody>
      )}
    </>
  );
  const lifeDates = describeLifeDates(person);

  return (
    <div className="mx-auto w-full max-w-xl wrap-anywhere">
      <RelativeGroup title="Parents">
        {parents.length ? (
          <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {pick(parents).map((parent) =>
              card(
                parent,
                [relationWord("parents", parent.gender), parentageOf(parent.id, person.id)]
                  .filter(Boolean)
                  .join(" · "),
              ),
            )}
          </ul>
        ) : (
          <Nobody>No parents have been added yet.</Nobody>
        )}
      </RelativeGroup>
      <Branch />

      <section
        aria-label="Selected person"
        className="overflow-hidden rounded-3xl border-2 border-primary bg-secondary/60"
      >
        <div className="bg-primary p-5 text-primary-foreground">
          <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-4">
            <PersonPortrait
              name={getPersonDisplayName(person)}
              photoPath={photoPaths[person.id] ?? null}
              className="size-20 border-2 border-primary-foreground/70 text-xl"
            />
            <div className="min-w-0">
              <p className="text-sm">{generation}</p>
              <h2
                ref={name}
                tabIndex={-1}
                className="heritage-display text-2xl leading-tight outline-hidden"
              >
                {getPersonDisplayName(person)}
              </h2>
              {person.id === myPersonId && <YouBadge className="mt-1.5 text-sm" />}
              {person.clans.length > 0 && <p className="mt-1 text-base">{clanNamesOf(person)}</p>}
            </div>
          </div>
          <p className="mt-4 flex items-start gap-2 text-base">
            <CalendarDays className="mt-1 size-4 shrink-0" /> {lifeDates || "Dates not added yet"}
          </p>
          {person.birth_place && (
            <p className="mt-1 flex items-start gap-2 text-base">
              <MapPin className="mt-1 size-4 shrink-0" /> {person.birth_place}
            </p>
          )}
          <div className="mt-5 grid grid-cols-2 gap-2">
            <Button
              variant="secondary"
              className="col-span-2 h-12 rounded-xl text-base"
              onClick={() => onOpenPerson(person)}
            >
              <UserRound /> View profile
            </Button>
            {editable && (
              <>
                <Button
                  variant="secondary"
                  className="h-12 rounded-xl text-base"
                  aria-label={`Edit ${getPersonDisplayName(person)}`}
                  onClick={() => onEditPerson(person)}
                >
                  <PencilLine /> Edit
                </Button>
                <Button
                  variant="secondary"
                  className="h-12 rounded-xl px-2 text-base"
                  onClick={() => onAddRelative(person, shown?.union.id)}
                >
                  <Plus /> Add relative
                </Button>
              </>
            )}
          </div>
        </div>

        <div className="p-4">
          <h3 className="text-base font-semibold">Partners & Spouses</h3>
          {!shown && <Nobody>No partner has been added yet.</Nobody>}
          {shown && unions.length === 1 && <div className="mt-1">{partnerDetails(shown)}</div>}
          {shown && unions.length > 1 && (
            <Tabs
              value={shown.union.id}
              onValueChange={(union) => setChosenUnion({ person: person.id, union })}
              className="mt-2"
            >
              <TabsList
                aria-label={`${getPersonDisplayName(person)}’s partners`}
                className="grid h-auto grid-cols-1 gap-1 rounded-xl bg-card p-1 min-[360px]:grid-cols-2"
              >
                {unions.map(({ union, partners, children }) => (
                  <TabsTrigger
                    key={union.id}
                    value={union.id}
                    className="min-h-14 flex-col whitespace-normal rounded-lg px-2 py-2 text-center text-foreground data-[state=active]:bg-primary data-[state=active]:text-primary-foreground"
                  >
                    <span className="text-base font-semibold leading-tight">
                      {partnerNames(partners)}
                    </span>
                    <span className="mt-0.5 text-sm">
                      {labelOf(lookups.union_statuses, union.status_code)} ·{" "}
                      {children.length === 1 ? "1 child" : `${children.length} children`}
                    </span>
                  </TabsTrigger>
                ))}
              </TabsList>
              <TabsContent value={shown.union.id} className="mt-3">
                {partnerDetails(shown)}
              </TabsContent>
            </Tabs>
          )}
        </div>
      </section>
      <Branch />

      {shown && (
        <RelativeGroup title={`Children with ${partnerNames(shown.partners)}`}>
          {shown.children.length ? (
            <ul className="space-y-2">{childCards(shown.children)}</ul>
          ) : (
            <Nobody>No children have been added here yet.</Nobody>
          )}
        </RelativeGroup>
      )}
      {(!shown || otherChildren.length > 0) && (
        <RelativeGroup title={shown ? "Other children" : "Children"} className={shown && "mt-5"}>
          {otherChildren.length ? (
            <ul className="space-y-2">{childCards(otherChildren)}</ul>
          ) : (
            <Nobody>No children have been added yet.</Nobody>
          )}
        </RelativeGroup>
      )}
    </div>
  );
}

function RelativeGroup({
  title,
  className,
  children,
}: {
  title: string;
  className?: string | undefined;
  children: ReactNode;
}) {
  return (
    <section aria-label={title} className={className}>
      <h3 className="mb-2 text-base font-semibold text-foreground">{title}</h3>
      {children}
    </section>
  );
}

function RelativeCard({
  person,
  relation,
  photoPath,
  isMe,
  onSelect,
}: {
  person: Person;
  relation: string;
  photoPath: string | null;
  isMe: boolean;
  onSelect: () => void;
}) {
  const lifeDates = describeLifeDates(person);
  return (
    <li className="min-w-0">
      <button
        type="button"
        onClick={onSelect}
        className="grid h-full min-h-20 w-full cursor-pointer grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-2xl border-2 border-primary/40 bg-card p-3 text-left text-foreground outline-hidden transition-colors hover:border-primary hover:bg-secondary/50 focus-visible:ring-3 focus-visible:ring-ring"
      >
        <PersonPortrait
          name={getPersonDisplayName(person)}
          photoPath={photoPath}
          className="size-14 text-base"
        />
        <span className="min-w-0">
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
            {relation} {isMe && <YouBadge />}
          </span>
          <span className="block text-lg font-semibold leading-tight">
            {getPersonDisplayName(person)}
          </span>
          {lifeDates && <span className="mt-0.5 block text-sm">{lifeDates}</span>}
        </span>
        <ChevronRight className="size-6 text-primary" />
      </button>
    </li>
  );
}

const Nobody = ({ children }: { children: ReactNode }) => (
  <p className="mt-1 rounded-2xl border border-dashed border-primary/40 px-4 py-3 text-base leading-6 text-foreground">
    {children}
  </p>
);

const Branch = () => <div aria-hidden className="mx-auto my-2 h-6 w-1 rounded-full bg-primary" />;
