import { getPersonDisplayName } from "@/lib/heritage-data";
import { useState } from "react";
import { ArrowLeft, UserPlus, UsersRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PersonForm, RelationshipForm, type ConnectionKind } from "@/components/workspace-forms";
import type { FamilyWorkspace } from "@/hooks/use-family-workspace";
import type { Person } from "@/lib/heritage-data";

// What the person being added to is to the relative: adding a parent makes them the child.
const relations: { label: string; kind: ConnectionKind }[] = [
  { label: "A parent", kind: "child" },
  { label: "A partner", kind: "spouse" },
  { label: "A child", kind: "parent" },
];

const choiceClass =
  "h-auto min-h-14 justify-start whitespace-normal rounded-xl text-left text-base";

/** Adds one relative step by step: who they are to someone, who that is, and how they are linked. */
export function AddRelative({
  data,
  from,
  unionId,
  onPersonAdded,
  onConnected,
}: {
  data: FamilyWorkspace;
  from: Person;
  unionId?: string;
  onPersonAdded: () => void;
  onConnected: () => void;
}) {
  const [kind, setKind] = useState<ConnectionKind | null>(null);
  const [isNew, setIsNew] = useState<boolean | null>(null);
  const [added, setAdded] = useState<Pick<Person, "id" | "full_name"> | null>(null);

  if (!kind)
    return (
      <div className="space-y-3">
        <p className="font-medium">
          Who would you like to add to {getPersonDisplayName(from)}’s family?
        </p>
        <div className="grid gap-2">
          {relations.map((relation) => (
            <Button
              key={relation.kind}
              variant="outline"
              className={choiceClass}
              onClick={() => setKind(relation.kind)}
            >
              {relation.label}
            </Button>
          ))}
        </div>
        <p className="text-sm leading-6 text-muted-foreground">
          Brothers and sisters appear on their own once they share a parent.
        </p>
      </div>
    );

  const relation = relations.find((item) => item.kind === kind)?.label.toLowerCase();
  if (isNew === null)
    return (
      <div className="space-y-3">
        <p className="font-medium">
          You are adding {relation} of {getPersonDisplayName(from)}. Is this person already in the
          tree?
        </p>
        <div className="grid gap-2">
          <Button variant="outline" className={choiceClass} onClick={() => setIsNew(true)}>
            <UserPlus /> No, add someone new
          </Button>
          <Button
            variant="outline"
            className={choiceClass}
            disabled={data.people.length < 2}
            onClick={() => setIsNew(false)}
          >
            <UsersRound /> Yes, choose them from the tree
          </Button>
        </div>
        <Button variant="ghost" className="h-11 rounded-xl" onClick={() => setKind(null)}>
          <ArrowLeft /> Back
        </Button>
      </div>
    );

  if (isNew && !added)
    return (
      <PersonForm
        familyId={data.family.id}
        familyCountry={data.family.country_code}
        people={data.people}
        clans={data.clans}
        onSaved={(id, full_name) => {
          setAdded({ id, full_name });
          onPersonAdded();
        }}
      />
    );

  return (
    <div className="space-y-4">
      {added && (
        <p role="status" className="rounded-xl bg-secondary px-4 py-3 text-sm leading-6">
          {added.full_name} is saved. One last step: save how they are connected.
        </p>
      )}
      <RelationshipForm
        familyId={data.family.id}
        // The new person is offered at once, before the family's list has loaded again.
        people={
          added && !data.people.some((person) => person.id === added.id)
            ? [...data.people, added]
            : data.people
        }
        relationships={data.relationships}
        unions={data.unions}
        initialFirst={from.id}
        initialKind={kind}
        {...(added ? { initialSecond: added.id } : {})}
        {...(unionId && kind === "parent" ? { initialUnion: unionId } : {})}
        onSaved={onConnected}
      />
    </div>
  );
}
