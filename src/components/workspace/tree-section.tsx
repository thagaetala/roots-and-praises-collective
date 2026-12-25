import { ClientOnly } from "@tanstack/react-router";
import { lazy, Suspense } from "react";
import { GitBranch, LoaderCircle, Plus, Search, UsersRound } from "lucide-react";
import { toast } from "sonner";
import { PersonProfile } from "@/components/person-profile";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { DialogRequest } from "@/components/workspace/workspace-dialog";
import { EmptyState, PageHeading } from "@/components/workspace/shared";
import { useFamilyUpdates, type FamilyWorkspace } from "@/hooks/use-family-workspace";
import { getGenerationDepth, getRelatives } from "@/lib/heritage-data";
import type { FamilyPermissions } from "@/lib/heritage-permissions";

const FamilyTreeIsland = lazy(() =>
  import("@/components/family-tree").then((module) => ({ default: module.FamilyTree })),
);

// Everything that names a person or is connected to one.
const personResources = [
  "people",
  "parentLinks",
  "unions",
  "poetry",
  "media",
  "histories",
  "events",
] as const;

export function TreeSection({
  data,
  permissions,
  personSearch,
  personId,
  onPersonSearchChange,
  onPersonChange,
  onOpen,
}: {
  data: FamilyWorkspace;
  permissions: FamilyPermissions;
  personSearch: string | undefined;
  personId: string | undefined;
  onPersonSearchChange: (search: string) => void;
  onPersonChange: (personId: string, section?: string) => void;
  onOpen: (dialog: DialogRequest) => void;
}) {
  const { refresh } = useFamilyUpdates(data.family.id);
  const search = (personSearch ?? "").trim().toLowerCase();
  const filteredPeople = data.people.filter((person) =>
    person.full_name.toLowerCase().includes(search),
  );
  const shownIds = new Set(filteredPeople.map((person) => person.id));
  const visibleRelations = data.relationships.filter(
    (relation) => shownIds.has(relation.person_id) && shownIds.has(relation.related_person_id),
  );
  const openPerson = data.people.find((person) => person.id === personId);
  const generationDepth = getGenerationDepth(data.people, data.parentLinks, data.unions);
  return (
    <>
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
              className="h-11 rounded-xl"
              onClick={() => onOpen({ mode: "relationship" })}
              disabled={data.people.length < 2}
            >
              <Plus /> Add connection
            </Button>
          )}
          {permissions.canEdit && (
            <Button
              className="h-11 rounded-xl shadow-none"
              onClick={() => onOpen({ mode: "person" })}
            >
              <Plus /> Add a person
            </Button>
          )}
        </PageHeading>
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
            {data.people.length} {data.people.length === 1 ? "person" : "people"} ·{" "}
            {Math.max(generationDepth + 1, data.people.length ? 1 : 0)}{" "}
            {generationDepth === 0 ? "generation" : "generations"}
          </div>
        </div>
        {data.people.length ? (
          <ClientOnly fallback={<TreeFallback />}>
            <Suspense fallback={<TreeFallback />}>
              <FamilyTreeIsland
                people={filteredPeople}
                relationships={visibleRelations}
                photoUrls={data.personPhotos}
                {...(openPerson ? { selectedPersonId: openPerson.id } : {})}
                editable={permissions.canEdit}
                onOpenPerson={(person) => onPersonChange(person.id)}
                onEditPerson={(person) => onOpen({ mode: "person", person })}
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
        <p className="mt-3 text-center text-xs text-muted-foreground">
          Tap a person to see their photo, dates and family · drag to move around, pinch to zoom
        </p>
      </section>
      {openPerson && (
        <PersonProfile
          person={openPerson}
          relatives={getRelatives(openPerson.id, data.people, data.parentLinks, data.unions)}
          photoUrls={data.personPhotos}
          canEdit={permissions.canEdit}
          canDelete={permissions.canDelete}
          people={data.people}
          connections={data.relationships.filter(
            (link) => link.person_id === openPerson.id || link.related_person_id === openPerson.id,
          )}
          onEditConnection={(link) => onOpen({ mode: "relationship", link })}
          onConnectionRemoved={() => {
            refresh("parentLinks", "unions");
            toast.success("Family link removed. Both people are still here.");
          }}
          onPersonDeleted={() => {
            onPersonChange("");
            refresh(...personResources);
            toast.success("Person deleted. Family memories have been kept.");
          }}
          onOpenPerson={(id) => onPersonChange(id)}
          onOpenTimeline={() => onPersonChange("", "timeline")}
          onClose={() => onPersonChange("")}
          onEdit={() => onOpen({ mode: "person", person: openPerson })}
          onAddConnection={() => onOpen({ mode: "relationship", from: openPerson.id })}
          onPhotoSaved={() => {
            refresh("people");
            toast.success("Photo saved.");
          }}
        />
      )}
    </>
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
