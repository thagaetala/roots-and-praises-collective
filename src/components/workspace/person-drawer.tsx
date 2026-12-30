import { useMemo } from "react";
import { toast } from "sonner";
import { PersonProfile } from "@/components/person-profile";
import type { DialogRequest } from "@/components/workspace/workspace-dialog";
import { useFamilyUpdates, type FamilyWorkspace } from "@/hooks/use-family-workspace";
import { findKinship, getRelatives, type Person } from "@/lib/heritage-data";
import { describeSaving } from "@/lib/heritage-files";
import type { FamilyPermissions } from "@/lib/heritage-permissions";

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

/** Someone's profile, opened over whichever section their name was chosen in. */
export function PersonDrawer({
  person,
  data,
  permissions,
  userId,
  onPersonChange,
  onOpen,
}: {
  person: Person;
  data: FamilyWorkspace;
  permissions: FamilyPermissions;
  userId: string;
  onPersonChange: (personId: string, section?: string) => void;
  onOpen: (dialog: DialogRequest) => void;
}) {
  const { refresh, update } = useFamilyUpdates(data.family.id);
  const { people, relationships, myPersonId } = data;
  const kinship = useMemo(
    () => findKinship(myPersonId, person.id, people, relationships),
    [myPersonId, person.id, people, relationships],
  );
  return (
    <PersonProfile
      kinship={kinship}
      person={person}
      data={data}
      relatives={getRelatives(person.id, data.people, data.parentLinks, data.unions)}
      canEdit={permissions.canEdit}
      canDelete={permissions.canDelete}
      connections={data.relationships.filter(
        (link) => link.person_id === person.id || link.related_person_id === person.id,
      )}
      onEditConnection={(link) => onOpen({ mode: "relationship", link })}
      onConnectionRemoved={() => {
        refresh("parentLinks", "unions");
        toast.success("Family link removed. Both people are still here.");
      }}
      onPersonDeleted={() => {
        onPersonChange("");
        refresh(
          ...personResources,
          "collaborators",
          "invites",
          "gatherings",
          "rsvps",
          "contributions",
        );
        toast.success("Person deleted. Family memories have been kept.");
      }}
      onOpenPerson={(id) => onPersonChange(id)}
      onOpenTimeline={() => onPersonChange("", "timeline")}
      onClose={() => onPersonChange("")}
      onMerge={() => {
        onPersonChange("");
        onOpen({ mode: "merge-person", firstId: person.id });
      }}
      onEdit={() => onOpen({ mode: "person", person })}
      onAddConnection={() => onOpen({ mode: "relationship", from: person.id })}
      account={{
        roles: data.roles,
        userId,
        onChanged: (personId) =>
          update("collaborators", (members) =>
            members.map((member) =>
              member.user_id === userId ? { ...member, person_id: personId } : member,
            ),
          ),
        onStale: () => refresh("collaborators"),
      }}
      onPhotoSaved={(file, bytesSent) => {
        refresh("people");
        toast.success(
          "Photo saved.",
          bytesSent < file.size ? { description: describeSaving(file.size, bytesSent) } : {},
        );
      }}
    />
  );
}
