import { useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { LoaderCircle } from "lucide-react";
import { toast } from "sonner";
import { GatheringsSection } from "@/components/gatherings-section";
import { Button } from "@/components/ui/button";
import { HeritageSection } from "@/components/workspace/heritage-section";
import { MemoriesSection } from "@/components/workspace/memories-section";
import { PhoneNavigation, Sidebar, WorkspaceHeader } from "@/components/workspace/navigation";
import { OverviewSection } from "@/components/workspace/overview-section";
import { PersonDrawer } from "@/components/workspace/person-drawer";
import { ProfileSection } from "@/components/workspace/profile-section";
import { RelativesSection } from "@/components/workspace/relatives-section";
import { sections } from "@/components/workspace/sections";
import { LoadingPage } from "@/components/workspace/shared";
import { StoriesSection } from "@/components/workspace/stories-section";
import { TimelineSection } from "@/components/workspace/timeline-section";
import { TreeSection } from "@/components/workspace/tree-section";
import { EmptyInvitation, FirstFamily } from "@/components/workspace/welcome";
import { WorkspaceDialog, type DialogRequest } from "@/components/workspace/workspace-dialog";
import { useAccount, useFamilyWorkspace } from "@/hooks/use-family-workspace";
import { useHeritageLookups } from "@/hooks/use-heritage-lookups";
import { supabase } from "@/integrations/supabase/client";
import { acceptFamilyInvite } from "@/lib/family-invites.functions";
import { gatheringTabFor, type GatheringTab } from "@/lib/gatherings";
import { treeFilterFor, type TreeFilter } from "@/lib/heritage-data";
import { permissionsFor } from "@/lib/heritage-permissions";

export function HeritageApp({
  userId,
  familyId: requestedFamilyId,
  section: requestedSection,
  albumId,
  personSearch,
  clanSearch,
  personId,
  treeView,
  focusId,
  treeFilter,
  gatheringId,
  gatheringTab,
  inviteToken,
  onSectionChange,
  onFamilyChange,
  onAlbumChange,
  onPersonSearchChange,
  onClanSearchChange,
  onPersonChange,
  onTreeChange,
  onGatheringChange,
  onInviteHandled,
}: {
  userId: string;
  familyId?: string;
  section?: string;
  albumId?: string;
  personSearch?: string;
  clanSearch?: string;
  personId?: string;
  treeView?: string;
  focusId?: string;
  treeFilter?: string;
  gatheringId?: string;
  gatheringTab?: string;
  inviteToken?: string;
  onSectionChange: (section: string) => void;
  onFamilyChange: (familyId: string, section?: string) => void;
  onAlbumChange: (albumId: string, section?: string) => void;
  onPersonSearchChange: (search: string) => void;
  onClanSearchChange: (search: string) => void;
  onPersonChange: (personId: string, section?: string) => void;
  onTreeChange: (change: { view?: string; focus?: string; filter?: TreeFilter }) => void;
  /** Opens a gathering, or the list of them when the id is empty. */
  onGatheringChange: (gatheringId: string, tab?: GatheringTab) => void;
  onInviteHandled: () => void;
}) {
  const account = useAccount(userId);
  const lookups = useHeritageLookups();
  const [dialog, setDialog] = useState<DialogRequest | null>(null);
  const [acceptingInvite, setAcceptingInvite] = useState(Boolean(inviteToken));
  const [inviteAttempted, setInviteAttempted] = useState(false);
  // The family being opened, until the address shows it too.
  const [openingFamilyId, setOpeningFamilyId] = useState("");
  const handledInvite = useRef("");
  const joinFamily = useServerFn(acceptFamilyInvite);
  const navigate = useNavigate({ from: "/app" });
  const queryClient = useQueryClient();

  const families = account.families.data ?? [];
  const profile = account.profile.data ?? null;
  const family =
    families.find((item) => item.id === openingFamilyId) ??
    families.find((item) => item.id === requestedFamilyId) ??
    families[0];
  const familyId = family?.id ?? "";
  const workspace = useFamilyWorkspace(family, userId);
  const { data } = workspace;
  const openPerson = data?.people.find((person) => person.id === personId);
  const permissions = permissionsFor(data?.role ?? "viewer");
  const currentSection =
    sections.find((item) => item.id === requestedSection)?.id ?? sections[0].id;

  const openFamily = (id: string, section?: string) => {
    setOpeningFamilyId(id);
    onFamilyChange(id, section);
  };

  useEffect(() => {
    if (openingFamilyId && openingFamilyId === requestedFamilyId) setOpeningFamilyId("");
    // Keep the address on the family that is shown, unless another one is just being opened.
    else if (!acceptingInvite && !openingFamilyId && familyId && familyId !== requestedFamilyId)
      onFamilyChange(familyId);
  }, [acceptingInvite, familyId, onFamilyChange, openingFamilyId, requestedFamilyId]);

  useEffect(() => {
    if (lookups.isError)
      toast.error("Some lists of choices couldn't be loaded. Please refresh the page.");
  }, [lookups.isError]);

  const acceptInvite = async (token: string) => {
    const { familyId: joinedId, problem } = await joinFamily({ data: { token } });
    onInviteHandled();
    if (!joinedId) {
      setInviteAttempted(true);
      toast.error(
        problem === "different_email"
          ? "This invitation was made for a different email address. Sign in with the invited email."
          : "This family invitation may have expired or already been used.",
      );
      return;
    }
    setOpeningFamilyId(joinedId);
    await account.families.refetch();
    openFamily(joinedId, "overview");
    toast.success("You’re now part of your family space.");
  };

  useEffect(() => {
    if (!inviteToken || handledInvite.current === inviteToken) return;
    handledInvite.current = inviteToken;
    setAcceptingInvite(true);
    acceptInvite(inviteToken)
      .catch(() => {
        onInviteHandled();
        setInviteAttempted(true);
        toast.error("We couldn't accept this invitation. Ask your relative for a fresh link.");
      })
      .finally(() => setAcceptingInvite(false));
    // Each invitation is used once, however often this page renders again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inviteToken]);

  const createFamily = async (newFamilyId: string) => {
    setDialog(null);
    setOpeningFamilyId(newFamilyId);
    const { data: saved } = await account.families.refetch();
    if (!saved?.some((item) => item.id === newFamilyId)) {
      setOpeningFamilyId("");
      toast.error(
        "Your family was created, but the list hasn't refreshed yet. Please refresh the page.",
      );
      return;
    }
    openFamily(newFamilyId, "overview");
    toast.success("Your family space is ready. This is a lovely place to begin.");
  };

  const handleSignOut = async () => {
    await queryClient.cancelQueries();
    queryClient.clear();
    const { error } = await supabase.auth.signOut();
    if (error) {
      toast.error("We couldn't sign you out yet. Please try again.");
      return;
    }
    await navigate({ to: "/auth", search: {}, replace: true });
  };
  const signOut = () => void handleSignOut();

  if (
    acceptingInvite ||
    account.families.isPending ||
    account.profile.isPending ||
    lookups.isPending
  ) {
    return (
      <LoadingPage
        label={acceptingInvite ? "Welcoming you to your family…" : "Gathering your family space…"}
      />
    );
  }

  if (!account.families.data) {
    return (
      <main className="grid min-h-screen place-items-center bg-background px-5">
        <LoadProblem
          message="We couldn't load your family space."
          onRetry={() => {
            void account.families.refetch();
            if (account.profile.isError) void account.profile.refetch();
          }}
        />
      </main>
    );
  }

  if (!family) {
    if (inviteAttempted) {
      return <EmptyInvitation onBack={() => void navigate({ to: "/auth", search: {} })} />;
    }
    return (
      <FirstFamily
        profileName={profile?.display_name ?? ""}
        onCreated={createFamily}
        onSignOut={signOut}
      />
    );
  }

  const displayName = profile?.display_name.trim() || "Friend";
  const profilePhoto =
    data?.memberProfiles.find((member) => member.id === userId)?.avatar_storage_path ?? null;
  const addFamily = () => setDialog({ mode: "new-family" });

  return (
    <div className="min-h-screen bg-background text-foreground lg:grid lg:grid-cols-[250px_minmax(0,1fr)]">
      <Sidebar
        families={families}
        familyId={familyId}
        role={data?.role ?? "viewer"}
        openInvites={data?.invites.filter((invite) => !invite.accepted_at).length ?? 0}
        currentSection={currentSection}
        onOpenFamily={openFamily}
        onSectionChange={onSectionChange}
        onNewFamily={addFamily}
        onSignOut={signOut}
      />

      <div className="min-w-0">
        <WorkspaceHeader
          families={families}
          familyId={familyId}
          profilePhoto={profilePhoto}
          displayName={displayName}
          canInvite={permissions.canManageCollaborators}
          onOpenFamily={openFamily}
          onInvite={() => setDialog({ mode: "invite" })}
          onOpenProfile={() => onSectionChange("profile")}
        />

        <main className="mx-auto max-w-[1320px] px-4 pb-28 pt-6 sm:px-7 sm:pt-8 lg:px-10 lg:pb-12 lg:pt-10">
          {!data &&
            (workspace.failed ? (
              <LoadProblem
                message="We couldn't load your family records."
                onRetry={workspace.retry}
              />
            ) : (
              <div
                role="status"
                className="flex items-center gap-2 rounded-2xl border border-border bg-card p-6 text-sm text-muted-foreground"
              >
                <LoaderCircle className="size-4 animate-spin" /> Your family space is opening…
              </div>
            ))}
          {data && currentSection === "overview" && (
            <OverviewSection
              data={data}
              permissions={permissions}
              displayName={displayName}
              onSectionChange={onSectionChange}
              onOpenGathering={(id) => onGatheringChange(id, "rsvps")}
              onOpen={setDialog}
            />
          )}
          {data && currentSection === "tree" && (
            <TreeSection
              data={data}
              permissions={permissions}
              personSearch={personSearch}
              personId={personId}
              chosenView={treeView}
              focusId={focusId}
              filter={treeFilterFor(treeFilter)}
              onPersonSearchChange={onPersonSearchChange}
              onOpenPerson={onPersonChange}
              onTreeChange={onTreeChange}
              onOpen={setDialog}
            />
          )}
          {data && currentSection === "heritage" && (
            <HeritageSection
              data={data}
              permissions={permissions}
              clanSearch={clanSearch}
              onClanSearchChange={onClanSearchChange}
              onOpen={setDialog}
              onOpenPerson={onPersonChange}
            />
          )}
          {data && currentSection === "memories" && (
            <MemoriesSection
              data={data}
              permissions={permissions}
              albumId={albumId}
              onAlbumChange={onAlbumChange}
              onOpen={setDialog}
              onOpenPerson={onPersonChange}
            />
          )}
          {data && currentSection === "timeline" && (
            <TimelineSection
              data={data}
              editable={permissions.canEdit}
              onAdd={() => setDialog({ mode: "timeline" })}
              onOpenPerson={onPersonChange}
            />
          )}
          {data && currentSection === "gatherings" && (
            <GatheringsSection
              data={data}
              permissions={permissions}
              userId={userId}
              displayName={displayName}
              gatheringId={gatheringId}
              tab={gatheringTabFor(gatheringTab)}
              onGatheringChange={onGatheringChange}
              onAlbumChange={(id) => onAlbumChange(id, "memories")}
              onOpen={setDialog}
              onOpenPerson={onPersonChange}
            />
          )}
          {data && currentSection === "stories" && (
            <StoriesSection data={data} permissions={permissions} onOpen={setDialog} />
          )}
          {data && currentSection === "relatives" && (
            <RelativesSection
              data={data}
              permissions={permissions}
              userId={userId}
              onOpen={setDialog}
              onFamilyDeleted={() => {
                queryClient.removeQueries({ queryKey: ["family", familyId] });
                void account.families.refetch();
                setOpeningFamilyId("");
              }}
            />
          )}
          {data && currentSection === "profile" && (
            <ProfileSection
              profile={profile}
              photoPath={profilePhoto}
              data={data}
              onEdit={() => setDialog({ mode: "profile" })}
              onSignOut={signOut}
            />
          )}
        </main>

        <PhoneNavigation
          currentSection={currentSection}
          onSectionChange={onSectionChange}
          onNewFamily={addFamily}
          onSignOut={signOut}
        />
      </div>

      {data && openPerson && (
        <PersonDrawer
          person={openPerson}
          data={data}
          permissions={permissions}
          userId={userId}
          onPersonChange={onPersonChange}
          onOpen={setDialog}
        />
      )}
      {data && (
        <WorkspaceDialog
          request={dialog}
          existingSelfPerson={data.people.find((person) => person.id === data.myPersonId) ?? null}
          data={data}
          userId={userId}
          profile={profile}
          onGatheringSaved={onGatheringChange}
          onClose={() => setDialog(null)}
          onFamilyCreated={createFamily}
          onProfileSaved={() => void account.profile.refetch()}
        />
      )}
    </div>
  );
}

function LoadProblem({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div role="alert" className="rounded-2xl border border-border bg-card p-6 text-sm">
      <p className="text-muted-foreground">{message} Please check your connection and try again.</p>
      <Button variant="outline" className="mt-4 h-11 rounded-xl" onClick={onRetry}>
        Try again
      </Button>
    </div>
  );
}
