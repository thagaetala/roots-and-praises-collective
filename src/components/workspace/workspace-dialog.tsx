import { MergePersonDialog } from "@/components/merge-person-dialog";
import { toast } from "sonner";
import { TreeExportDialog } from "@/components/tree-export-dialog";
import { TreeImportDialog } from "@/components/tree-import-dialog";
import { findReplacementBlockers } from "@/lib/tree-import";
import { permissionsFor } from "@/lib/heritage-permissions";
import { GatheringForm, PledgeForm, RsvpForm } from "@/components/gathering-forms";
import { WhoIsWho } from "@/components/who-is-who";
import { CollaboratorPersonForm } from "@/components/my-place";
import { AddRelative } from "@/components/workspace/add-relative";
import { OralHistoryForm, type OralHistory } from "@/components/oral-history-form";
import { PraiseForm, type Praise } from "@/components/praise-form";
import { EditStoryForm, StoryForm, type FamilyStory } from "@/components/story-form";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlbumForm,
  ClanForm,
  InviteForm,
  MemoryUploadForm,
  NewFamilyForm,
  PersonForm,
  ProfileForm,
  RelationshipForm,
  TimelineForm,
} from "@/components/workspace-forms";
import {
  useFamilyUpdates,
  type FamilyResource,
  type FamilyWorkspace,
  type Profile,
} from "@/hooks/use-family-workspace";
import { gatheringRights, type ContributionKind, type Rsvp } from "@/lib/gatherings";
import type { Clan, FamilyLink, Person } from "@/lib/heritage-data";

/** The form to open, with the record it starts from. */
export type DialogRequest =
  | { mode: "merge-person"; firstId: string; secondId?: string }
  | { mode: "person"; person?: Person }
  /** Someone new or already on the tree, connected to `from`; `unionId` is offered for a child. */
  | { mode: "relative"; from: Person; unionId?: string }
  | { mode: "relationship"; link?: FamilyLink; from?: string }
  | { mode: "clan"; clan?: Clan }
  /** Who a collaborator is on the tree. */
  | { mode: "collaborator-person"; memberId: string }
  /** Who the signed-in person is on the tree. */
  | { mode: "find-myself" }
  /** A new gathering, or the one to change. */
  | { mode: "gathering"; gatheringId?: string }
  /** An answer an organiser records for a relative, or changes. */
  | { mode: "gathering-rsvp"; gatheringId: string; rsvp?: Rsvp }
  | { mode: "pledge"; gatheringId: string; kind: ContributionKind }
  | { mode: "upload"; files: File[] }
  | { mode: "praise"; praise?: Praise }
  | { mode: "history"; history: OralHistory }
  | { mode: "edit-story"; story: FamilyStory }
  | {
      mode:
        | "record"
        | "timeline"
        | "album"
        | "invite"
        | "story"
        | "profile"
        | "new-family"
        | "import-tree"
        | "export-tree";
    };

export function WorkspaceDialog({
  request,
  data,
  userId,
  profile,
  existingSelfPerson = null,
  onGatheringSaved,
  onClose,
  onFamilyCreated,
  onProfileSaved,
}: {
  request: DialogRequest | null;
  data: FamilyWorkspace;
  userId: string;
  profile: Profile | null;
  existingSelfPerson?: Person | null;
  /** Shows a gathering that was just planned. */
  onGatheringSaved: (gatheringId: string) => void;
  onClose: () => void;
  onFamilyCreated: (familyId: string) => Promise<void>;
  onProfileSaved: () => void;
}) {
  const familyId = data.family.id;
  const { refresh, update } = useFamilyUpdates(familyId);
  const linkedMember =
    request?.mode === "collaborator-person"
      ? permissionsFor(data.role).canManageCollaborators &&
        data.roles.find((member) => member.id === request.memberId)
      : request?.mode === "find-myself" && data.roles.find((member) => member.user_id === userId);
  const requestedGathering =
    request && "gatheringId" in request
      ? data.gatherings.find((item) => item.id === request.gatheringId)
      : undefined;
  const { canEdit } = permissionsFor(data.role);
  const canOrganise =
    requestedGathering && gatheringRights(requestedGathering, userId, canEdit).canOrganise;
  // Each form names what it changed, so nothing else is loaded again.
  const saved =
    (message: string, ...changed: FamilyResource[]) =>
    () => {
      onClose();
      refresh(...changed);
      toast.success(message);
    };

  const keepRecording = (event: Event) => {
    if (request?.mode === "praise" || request?.mode === "record" || request?.mode === "gathering")
      event.preventDefault();
  };

  const shareInvite = async (token: string) => {
    onClose();
    refresh("invites");
    const url = `${window.location.origin}/invite/${token}`;
    try {
      await navigator.clipboard.writeText(url);
      toast.success("Your private invitation link is ready and copied.");
    } catch {
      toast.success("Your private invitation link is ready. Copy it from the Relatives page.");
    }
  };

  return (
    <Dialog
      open={request !== null}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent
        // A tap beside the form or a stray key must not throw away a recording or a long form.
        onInteractOutside={keepRecording}
        onEscapeKeyDown={keepRecording}
        className="min-w-0 max-h-[90vh] [&>button:last-child]:size-12 wrap-anywhere overflow-y-auto rounded-2xl p-5 sm:max-w-xl sm:p-7"
      >
        <DialogHeader className="mb-2 pr-7 text-left">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-primary">
            {data.family.surname || "Your family"}
          </p>
          <DialogTitle className="heritage-display text-3xl">
            {dialogTitle(request?.mode)}
          </DialogTitle>
          <DialogDescription className="leading-6">
            {dialogDescription(request?.mode)}
          </DialogDescription>
        </DialogHeader>
        <WhoIsWho people={data.people} parentLinks={data.parentLinks}>
          {request?.mode === "merge-person" && permissionsFor(data.role).canDelete && (
            <MergePersonDialog
              data={data}
              userId={userId}
              onClose={onClose}
              firstId={request.firstId}
              {...(request.secondId ? { secondId: request.secondId } : {})}
              onSaved={saved(
                "Duplicate merged. Family connections and memories have been kept.",
                "people",
                "parentLinks",
                "unions",
                "media",
                "histories",
                "events",
                "poetry",
                "duplicateDismissals",
                "collaborators",
                "invites",
                "gatherings",
                "rsvps",
                "contributions",
              )}
            />
          )}
          {request?.mode === "import-tree" && permissionsFor(data.role).canEdit && (
            <TreeImportDialog
              familyId={familyId}
              familyName={data.family.surname}
              people={data.people}
              parentLinks={data.parentLinks}
              canReplace={permissionsFor(data.role).canDelete}
              replacementBlockers={findReplacementBlockers(data)}
              onSaved={() =>
                refresh(
                  "people",
                  "parentLinks",
                  "unions",
                  "collaborators",
                  "invites",
                  "gatherings",
                  "rsvps",
                  "contributions",
                )
              }
              onClose={onClose}
            />
          )}
          {request?.mode === "export-tree" && permissionsFor(data.role).canManageCollaborators && (
            <TreeExportDialog data={data} />
          )}
          {request?.mode === "person" && (
            <PersonForm
              key={request.person?.id ?? "new-person"}
              familyId={familyId}
              {...(request.person ? { person: request.person } : {})}
              people={data.people}
              familyCountry={data.family.country_code}
              clans={data.clans}
              onSaved={saved("Family member saved.", "people", "clans")}
            />
          )}
          {request?.mode === "relative" && (
            <AddRelative
              key={request.from.id}
              data={data}
              from={request.from}
              {...(request.unionId ? { unionId: request.unionId } : {})}
              onPersonAdded={() => refresh("people", "clans")}
              onConnected={saved("Family connection saved.", "parentLinks", "unions")}
            />
          )}
          {request?.mode === "relationship" && (
            <RelationshipForm
              key={request.link?.id ?? request.from ?? "new-connection"}
              familyId={familyId}
              {...(request.link ? { relationship: request.link } : {})}
              relationships={data.relationships}
              unions={data.unions}
              {...(request.from ? { initialFirst: request.from } : {})}
              people={data.people}
              onSaved={saved("Family connection saved.", "parentLinks", "unions")}
            />
          )}
          {request?.mode === "clan" && (
            <ClanForm
              key={request.clan?.id ?? "new-clan"}
              familyId={familyId}
              {...(request.clan ? { clan: request.clan } : {})}
              onSaved={saved("Clan identity saved.", "clans", "people")}
            />
          )}
          {request?.mode === "praise" && (
            <PraiseForm
              key={request.praise?.id ?? "new-praise"}
              familyId={familyId}
              {...(request.praise ? { praise: request.praise } : {})}
              data={data}
              onSaved={saved(
                request.praise
                  ? "Your changes to these words are saved."
                  : "These words are now part of your family story.",
                "poetry",
                "media",
              )}
            />
          )}
          {request?.mode === "history" && (
            <OralHistoryForm
              key={request.history.id}
              history={request.history}
              people={data.people}
              onSaved={saved("The recording's details are saved.", "histories")}
            />
          )}
          {request?.mode === "timeline" && (
            <TimelineForm
              familyId={familyId}
              people={data.people}
              onSaved={saved("Added to your family timeline.", "events")}
            />
          )}
          {request?.mode === "album" && (
            <AlbumForm
              familyId={familyId}
              userId={userId}
              onSaved={saved("Your family album is ready.", "albums")}
            />
          )}
          {request?.mode === "invite" && (
            <InviteForm data={data} userId={userId} onCreated={shareInvite} />
          )}
          {linkedMember && (
            <CollaboratorPersonForm
              key={linkedMember.id}
              data={data}
              member={linkedMember}
              userId={userId}
              onSaved={(personId) => {
                onClose();
                update("collaborators", (members) =>
                  members.map((member) =>
                    member.id === linkedMember.id ? { ...member, person_id: personId } : member,
                  ),
                );
                toast.success(
                  personId && linkedMember.user_id === userId
                    ? "Saved. Open any relative to see how you are related."
                    : personId
                      ? "Saved. The tree now opens on their card for them."
                      : "The link to the tree is removed.",
                );
              }}
              onStale={() => refresh("collaborators")}
            />
          )}
          {request?.mode === "gathering" &&
            (request.gatheringId ? requestedGathering && canOrganise : canEdit) && (
              <GatheringForm
                key={request.gatheringId ?? "new-gathering"}
                data={data}
                userId={userId}
                {...(requestedGathering ? { gathering: requestedGathering } : {})}
                onSaved={(saved, albumProblem) => {
                  onClose();
                  update("gatherings", (gatherings) => putRow(gatherings, saved));
                  refresh("albums");
                  toast.success(
                    requestedGathering ? "Your changes are saved." : "Your gathering is ready.",
                  );
                  if (albumProblem)
                    toast.error(
                      "The photo album couldn't be created. Try again from the gathering.",
                    );
                  if (!requestedGathering) onGatheringSaved(saved.id);
                }}
              />
            )}
          {request?.mode === "gathering-rsvp" && requestedGathering && canOrganise && (
            <RsvpForm
              key={request.rsvp?.id ?? "new-rsvp"}
              data={data}
              gathering={requestedGathering}
              {...(request.rsvp ? { rsvp: request.rsvp } : {})}
              onSaved={(saved) => {
                onClose();
                update("rsvps", (rsvps) => putRow(rsvps, saved));
                toast.success(`The answer for ${saved.attendee_name} is saved.`);
              }}
            />
          )}
          {request?.mode === "pledge" && requestedGathering && (
            <PledgeForm
              key={request.gatheringId}
              data={data}
              gathering={requestedGathering}
              userId={userId}
              displayName={profile?.display_name.trim() || "Family relative"}
              initialKind={request.kind}
              canRecordForOthers={canEdit}
              onSaved={(saved) => {
                onClose();
                update("contributions", (contributions) => putRow(contributions, saved));
                toast.success("Thank you. This is now on the family's list.");
              }}
            />
          )}
          {request?.mode === "story" && (
            <StoryForm
              familyId={familyId}
              onSaved={saved("Your family's story has been saved.", "stories")}
            />
          )}
          {request?.mode === "edit-story" && (
            <EditStoryForm
              key={request.story.id}
              story={request.story}
              onSaved={saved("Your story changes are saved.", "stories")}
            />
          )}
          {request?.mode === "profile" && profile && (
            <ProfileForm
              profile={profile}
              onSaved={() => {
                onProfileSaved();
                saved("Your profile has been saved.", "collaborators")();
              }}
            />
          )}
          {request?.mode === "upload" && (
            <MemoryUploadForm
              familyId={familyId}
              people={data.people}
              albums={data.albums}
              files={request.files}
              onSaved={({ added, skipped }) => {
                onClose();
                refresh("media", "histories");
                if (added)
                  toast.success(
                    `${added} ${added === 1 ? "memory" : "memories"} added to your family space.`,
                  );
                if (skipped)
                  toast.error(
                    `${skipped} file${skipped === 1 ? "" : "s"} could not be added. Check the file type, size, or your Editor access.`,
                  );
              }}
            />
          )}
          {request?.mode === "record" && (
            <MemoryUploadForm
              recording
              familyId={familyId}
              people={data.people}
              albums={data.albums}
              onSaved={saved(
                "The voice story is saved in your oral history vault.",
                "media",
                "histories",
              )}
            />
          )}
          {request?.mode === "new-family" && (
            <NewFamilyForm
              isAdditionalFamily
              existingSelfPerson={existingSelfPerson}
              profileName={profile?.display_name ?? ""}
              onCreated={onFamilyCreated}
            />
          )}
        </WhoIsWho>
      </DialogContent>
    </Dialog>
  );
}

/** Replaces a saved record in a list, or adds it at the end. */
const putRow = <Row extends { id: string }>(rows: Row[], saved: Row) =>
  rows.some((row) => row.id === saved.id)
    ? rows.map((row) => (row.id === saved.id ? saved : row))
    : [...rows, saved];

function dialogTitle(mode: DialogRequest["mode"] | undefined) {
  switch (mode) {
    case "merge-person":
      return "Merge duplicate person";
    case "import-tree":
      return "Import a family tree";
    case "export-tree":
      return "Export your family tree";
    case "person":
      return "A person in your story";
    case "relative":
      return "Add a relative";
    case "relationship":
      return "Connect family members";
    case "clan":
      return "Clan identity";
    case "praise":
      return "Words worth keeping";
    case "history":
      return "About this recording";
    case "timeline":
      return "A day the family remembers";
    case "album":
      return "A new family album";
    case "invite":
      return "Welcome a relative";
    case "collaborator-person":
      return "Who are they on the tree?";
    case "find-myself":
      return "Find yourself on the tree";
    case "gathering":
      return "Are Tsebaneng";
    case "gathering-rsvp":
      return "Record an answer";
    case "pledge":
      return "Pledge your part";
    case "story":
      return "Create a family story";
    case "edit-story":
      return "Edit story";
    case "profile":
      return "Your profile";
    case "upload":
      return "Add family memories";
    case "record":
      return "Record a voice story";
    case "new-family":
      return "Create another family";
    default:
      return "Your family";
  }
}

function dialogDescription(mode: DialogRequest["mode"] | undefined) {
  switch (mode) {
    case "merge-person":
      return "Compare two records before keeping them as one relative.";
    case "import-tree":
      return "Review a GEDCOM or CSV file before adding it to your private family tree.";
    case "export-tree":
      return "Keep your own copy, or take your tree to another genealogy service.";
    case "person":
      return "Add what you know now. You can return and fill in more details later.";
    case "relative":
      return "Add someone new, or connect someone who is already in the tree.";
    case "relationship":
      return "Choose two people and describe how they are connected.";
    case "clan":
      return "Use the names and spellings your family recognises. Only the clan name is needed.";
    case "praise":
      return "Keep these words in the form and language your relatives use.";
    case "history":
      return "Write down what the story is about and who tells it. The recording itself stays as it is.";
    case "timeline":
      return "Add a celebration, a move or another family milestone.";
    case "album":
      return "Create a place to gather related family photographs.";
    case "invite":
      return "Choose an Editor or Viewer. Only this family’s Owner can invite relatives.";
    case "collaborator-person":
      return "Their own card gets a “You” badge, and the family tree opens on it when they sign in.";
    case "find-myself":
      return "Choose your own name. Every profile then says how that person is related to you.";
    case "gathering":
      return "Only the name is needed now. You can come back and fill in the rest.";
    case "gathering-rsvp":
      return "For a relative who can't answer on their own phone.";
    case "pledge":
      return "Promise money, bring something, or take on a task.";
    case "story":
      return "Your family chooses what details to share before each story.";
    case "edit-story":
      return "Keep the words your family recognises and correct anything that doesn't feel right.";
    case "profile":
      return "This profile is separate from the sign-in details for your account.";
    case "upload":
      return "Add a caption, tag your relatives and remember when this was made.";
    case "record":
      return "Record someone telling a story, listen back to it, then add who is speaking.";
    case "new-family":
      return "Start a new private family space. Your profile remains the same across the families you create.";
    default:
      return "";
  }
}
