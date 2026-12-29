import { getPersonDisplayName } from "@/lib/heritage-data";
import { ClientOnly } from "@tanstack/react-router";
import { lazy, Suspense, useMemo, useState } from "react";
import {
  Download,
  GitBranch,
  LoaderCircle,
  LocateFixed,
  Plus,
  Search,
  UserRound,
  UsersRound,
  Waypoints,
  Upload,
} from "lucide-react";
import { DismissedDuplicatePairs } from "@/components/dismissed-duplicate-pairs";
import { AncestorLine } from "@/components/kinship";
import { FamilyFocusView } from "@/components/family-focus-view";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import type { DialogRequest } from "@/components/workspace/workspace-dialog";
import { EmptyState, PageHeading } from "@/components/workspace/shared";
import type { FamilyWorkspace } from "@/hooks/use-family-workspace";
import { useNarrowScreen } from "@/hooks/use-narrow-screen";
import {
  ancestorGenerations,
  bestConnected,
  buildFamilyGraph,
  describeLifeDates,
  relationHints,
  findByName,
  familyOf,
  findDuplicatePersonPairs,
  generationLevelsOf,
  getRelatedComponentIds,
  spellingFound,
  treeViewFor,
  type Person,
  type TreeFilter,
} from "@/lib/heritage-data";
import { cn } from "@/lib/utils";
import type { FamilyPermissions } from "@/lib/heritage-permissions";

const treeFilters: { id: TreeFilter; label: string }[] = [
  { id: "everyone", label: "Everyone" },
  { id: "related", label: "Related to me" },
  { id: "ancestors", label: "My direct ancestors" },
];

const FamilyTreeIsland = lazy(() =>
  import("@/components/family-tree").then((module) => ({ default: module.FamilyTree })),
);

export function TreeSection({
  data,
  permissions,
  personSearch,
  personId,
  chosenView,
  focusId,
  filter: chosenFilter = "everyone",
  onPersonSearchChange,
  onOpenPerson,
  onTreeChange,
  onOpen,
}: {
  data: FamilyWorkspace;
  permissions: FamilyPermissions;
  personSearch: string | undefined;
  personId: string | undefined;
  /** "focus" or "canvas" once someone has chosen; until then the screen's width decides. */
  chosenView: string | undefined;
  /** The person the Focus view shows. */
  focusId: string | undefined;
  /** Whom to show; only someone who is on the tree can leave people out. */
  filter?: TreeFilter;
  onPersonSearchChange: (search: string) => void;
  onOpenPerson: (personId: string) => void;
  onTreeChange: (change: { view?: string; focus?: string; filter?: TreeFilter }) => void;
  onOpen: (dialog: DialogRequest) => void;
}) {
  const { people, parentLinks, unions } = data;
  const duplicates = useMemo(
    () =>
      findDuplicatePersonPairs(people, {
        relationships: data.relationships,
        dismissedPairs: data.duplicateDismissals,
      }),
    [people, data.relationships, data.duplicateDismissals],
  );
  const [dismissed, setDismissed] = useState("");
  const duplicateKey =
    (data.family?.id ?? "") + ":" + duplicates.map((p) => p.first.id + p.second.id).join(":");
  const firstPair = duplicates[0];
  const view = treeViewFor(chosenView, useNarrowScreen());
  const graph = useMemo(
    () => buildFamilyGraph(people, parentLinks, unions),
    [people, parentLinks, unions],
  );
  const levels = useMemo(
    () => generationLevelsOf(people, parentLinks, unions),
    [people, parentLinks, unions],
  );
  const hints = useMemo(() => relationHints(people, parentLinks), [people, parentLinks]);
  const generations = Math.max(0, ...levels.values()) + (people.length ? 1 : 0);
  const search = (personSearch ?? "").trim();
  const me = people.find((person) => person.id === data.myPersonId);
  const myId = me?.id;
  const filter = me ? chosenFilter : "everyone";
  const ancestors = useMemo(
    () => (myId ? ancestorGenerations(myId, parentLinks) : new Map<string, number>()),
    [myId, parentLinks],
  );
  const shown = useMemo(() => {
    if (!myId || filter === "everyone") return { people, parentLinks, unions };
    const ids =
      filter === "ancestors"
        ? new Set([myId, ...ancestors.keys()])
        : getRelatedComponentIds(myId, data.relationships);
    return familyOf(ids, { people, parentLinks, unions });
  }, [myId, filter, ancestors, people, parentLinks, unions, data.relationships]);
  const found = findByName(shown.people, search);
  const ancestorList = view === "focus" && filter === "ancestors";
  const openPerson = people.find((person) => person.id === personId);
  const chosenFocus = shown.people.find((person) => person.id === focusId);
  const focused = chosenFocus ?? me ?? bestConnected(people, graph);
  const editPerson = (person: Person) => onOpen({ mode: "person", person });
  return (
    <section>
      <PageHeading
        eyebrow="OUR PEOPLE"
        title="The family tree"
        description="Add names as they come to mind. You can fill in the details when you are ready."
        icon={<GitBranch className="size-5" />}
      >
        {permissions.canEdit && (
          <Button
            variant="outline"
            className="h-12 rounded-xl"
            onClick={() => onOpen({ mode: "import-tree" })}
          >
            <Upload /> Import tree
          </Button>
        )}
        {permissions.canManageCollaborators && (
          <Button
            variant="outline"
            className="h-12 rounded-xl"
            onClick={() => onOpen({ mode: "export-tree" })}
            disabled={people.length === 0}
          >
            <Download /> Export tree
          </Button>
        )}
        {permissions.canEdit && (
          <Button
            variant="outline"
            className="h-12 rounded-xl"
            onClick={() => onOpen({ mode: "relationship" })}
            disabled={data.people.length < 2}
          >
            <Plus /> Add connection
          </Button>
        )}
        {permissions.canEdit && (
          <Button
            className="h-12 rounded-xl shadow-none"
            onClick={() => onOpen({ mode: "person" })}
          >
            <Plus /> Add a person
          </Button>
        )}
      </PageHeading>
      {permissions.canDelete && firstPair && dismissed !== duplicateKey && (
        <div className="mb-5 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 rounded-xl border border-border bg-secondary/40 p-2">
          <Button
            variant="ghost"
            className="h-auto min-h-12 justify-start whitespace-normal text-left"
            onClick={() =>
              onOpen({
                mode: "merge-person",
                firstId: firstPair.first.id,
                secondId: firstPair.second.id,
              })
            }
          >
            {duplicates.length} possible duplicate {duplicates.length === 1 ? "pair" : "pairs"} —
            Review
          </Button>
          <Button
            variant="ghost"
            className="h-12"
            aria-label="Dismiss possible duplicates"
            onClick={() => setDismissed(duplicateKey)}
          >
            Dismiss
          </Button>
        </div>
      )}
      {permissions.canDelete && (data.duplicateDismissals?.length ?? 0) > 0 && (
        <DismissedDuplicatePairs data={data} />
      )}
      {permissions.canEdit && people.length <= 1 && (
        <p className="mb-5 text-sm leading-6 text-muted-foreground">
          Have a MyHeritage GEDCOM file? Import it after creating your space.
        </p>
      )}
      {people.length > 1 && !me && data.roles && (
        <Button
          variant="ghost"
          className="mb-5 h-auto min-h-12 w-full justify-start whitespace-normal rounded-xl border border-dashed border-primary/40 px-4 py-2.5 text-left font-normal leading-6 sm:w-auto"
          onClick={() => onOpen({ mode: "find-myself" })}
        >
          <LocateFixed className="text-primary" /> Find yourself on the tree to see how everyone is
          related to you
        </Button>
      )}
      <div className="mb-5 grid grid-cols-1 gap-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
        <div className="relative max-w-md">
          <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            aria-label="Search family members"
            value={personSearch ?? ""}
            onChange={(event) => onPersonSearchChange(event.target.value)}
            placeholder="Search the family tree"
            className="h-11 rounded-xl bg-card pl-10"
          />
        </div>
        <div className="text-xs text-muted-foreground">
          {filter === "everyone" ? "" : `${shown.people.length} of `}
          {people.length} {people.length === 1 ? "person" : "people"} · {generations}{" "}
          {generations === 1 ? "generation" : "generations"}
        </div>
      </div>
      {people.length > 0 && (
        <ToggleGroup
          type="single"
          value={view}
          onValueChange={(next) => {
            if (next) onTreeChange({ view: next });
          }}
          aria-label="How to show the tree"
          className="mb-5 grid w-full grid-cols-2 gap-1 rounded-2xl border border-border bg-card p-1 sm:w-80"
        >
          {[
            { value: "focus", label: "Focus view", icon: <UserRound /> },
            { value: "canvas", label: "Canvas view", icon: <Waypoints /> },
          ].map((option) => (
            <ToggleGroupItem
              key={option.value}
              value={option.value}
              className="h-12 rounded-xl px-2 text-base data-[state=on]:bg-primary data-[state=on]:text-primary-foreground"
            >
              {option.icon} {option.label}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      )}
      {me && (
        <div
          role="group"
          aria-label="Who to show on the tree"
          className="mb-5 flex flex-wrap gap-2"
        >
          {treeFilters.map(({ id, label }) => (
            <button
              key={id}
              type="button"
              aria-pressed={filter === id}
              onClick={() => onTreeChange({ filter: id })}
              className={cn(
                "min-h-11 cursor-pointer rounded-full border px-3.5 text-sm font-medium outline-hidden transition focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
                filter === id
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-card hover:bg-secondary/60",
              )}
            >
              {label}
            </button>
          ))}
        </div>
      )}
      <p role="status" className={search ? "mb-3 text-sm text-foreground" : "sr-only"}>
        {search &&
          (found.length === 0
            ? filter === "everyone"
              ? `Nobody in the tree is called “${search}”.`
              : `Nobody shown here is called “${search}”. Choose Everyone to search the whole tree.`
            : view === "focus" && !ancestorList
              ? "Choose who you were looking for:"
              : `${found.length} ${found.length === 1 ? "relative" : "relatives"} found and highlighted.`)}
      </p>
      {view === "focus" && !ancestorList && found.length > 0 && (
        <ul aria-label="People found" className="mb-6 grid max-w-xl gap-2">
          {found.slice(0, 8).map((person) => (
            <li key={person.id}>
              <Button
                variant="outline"
                className="h-auto min-h-14 w-full flex-col items-start gap-0 whitespace-normal rounded-xl border-primary/40 bg-card py-2 text-left text-base wrap-anywhere"
                onClick={() => onTreeChange({ focus: person.id })}
              >
                <span className="font-semibold">{getPersonDisplayName(person)}</span>
                <span className="text-sm font-normal">
                  {[describeLifeDates(person), hints.get(person.id)].filter(Boolean).join(" · ")}
                </span>
                {spellingFound(person, search) && (
                  <span className="text-sm font-normal">
                    Clan surname also written {spellingFound(person, search)}
                  </span>
                )}
              </Button>
            </li>
          ))}
          {found.length > 8 && (
            <li className="text-sm text-muted-foreground">
              And {found.length - 8} more. Type more of the name to find them.
            </li>
          )}
        </ul>
      )}
      {me && view === "focus" && !ancestorList && focused?.id !== me.id && (
        <div className="mx-auto mb-4 max-w-xl">
          <Button
            variant="outline"
            className="h-12 w-full rounded-xl bg-card text-base"
            onClick={() => onTreeChange({ focus: me.id })}
          >
            <LocateFixed /> Centre on me
          </Button>
        </div>
      )}
      {me && ancestorList ? (
        <AncestorLine
          me={me}
          people={search ? found : shown.people}
          searching={Boolean(search)}
          generations={ancestors}
          photoPaths={data.personPhotos}
          onOpenPerson={onOpenPerson}
        />
      ) : focused && view === "focus" ? (
        <FamilyFocusView
          person={focused}
          people={people}
          parentLinks={parentLinks}
          graph={graph}
          photoPaths={data.personPhotos}
          generation={`Generation ${(levels.get(focused.id) ?? 0) + 1} of ${generations}`}
          editable={permissions.canEdit}
          myPersonId={me?.id}
          onFocus={(id) => onTreeChange({ focus: id })}
          onOpenPerson={(person) => onOpenPerson(person.id)}
          onEditPerson={editPerson}
          onAddRelative={(from, unionId) =>
            onOpen({ mode: "relative", from, ...(unionId ? { unionId } : {}) })
          }
        />
      ) : focused ? (
        <ClientOnly fallback={<TreeFallback />}>
          <Suspense fallback={<TreeFallback />}>
            <FamilyTreeIsland
              key={filter}
              people={shown.people}
              parentLinks={shown.parentLinks}
              unions={shown.unions}
              photoPaths={data.personPhotos}
              {...(openPerson ? { selectedPersonId: openPerson.id } : {})}
              foundIds={found.map((person) => person.id)}
              // A line of ancestors is shown whole, so where it begins is easy to see.
              openOnId={filter === "ancestors" ? undefined : (chosenFocus ?? me)?.id}
              myPersonId={me?.id}
              editable={permissions.canEdit}
              onOpenPerson={(person) => onOpenPerson(person.id)}
              onEditPerson={editPerson}
            />
          </Suspense>
        </ClientOnly>
      ) : (
        <EmptyState
          icon={<UsersRound />}
          title="Start with the names you remember."
          copy="The tree grows one family member and one connection at a time."
          action={
            permissions.canEdit ? (
              <Button onClick={() => onOpen({ mode: "person" })}>Add the first person</Button>
            ) : undefined
          }
        />
      )}
      {people.length > 0 && (
        <p className="mt-4 text-center text-sm leading-6 text-muted-foreground">
          {ancestorList
            ? "Tap someone to see their photo, dates and family."
            : view === "focus"
              ? "Tap a parent, partner or child to move to them."
              : "Tap a person to see their photo, dates and family · drag to move around, pinch to zoom"}
        </p>
      )}
    </section>
  );
}

function TreeFallback() {
  return (
    <div className="grid h-[500px] place-items-center rounded-2xl border border-border bg-card text-sm text-muted-foreground">
      <span className="inline-flex items-center gap-2">
        <LoaderCircle className="size-4 animate-spin" /> Arranging the family tree…
      </span>
    </div>
  );
}
