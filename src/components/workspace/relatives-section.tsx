import {
  Copy,
  Crown,
  GitBranch,
  LockKeyhole,
  MailPlus,
  PencilLine,
  Plus,
  ShieldCheck,
  UsersRound,
} from "lucide-react";
import { toast } from "sonner";
import { CollaboratorControls, RevokeInviteButton } from "@/components/collaborator-controls";
import { PrivateImage } from "@/components/private-file";
import { Button } from "@/components/ui/button";
import { FamilyPrivacyControls, GiveOwnershipControl } from "@/components/privacy-controls";
import type { DialogRequest } from "@/components/workspace/workspace-dialog";
import { PageHeading, RoleIcon } from "@/components/workspace/shared";
import {
  useFamilyHistory,
  useFamilyUpdates,
  type FamilyWorkspace,
} from "@/hooks/use-family-workspace";
import { formatDate, getPersonDisplayName } from "@/lib/heritage-data";
import type { FamilyPermissions } from "@/lib/heritage-permissions";

export function RelativesSection({
  data,
  permissions,
  userId,
  onOpen,
  onFamilyDeleted,
}: {
  data: FamilyWorkspace;
  permissions: FamilyPermissions;
  userId: string;
  onOpen: (dialog: DialogRequest) => void;
  onFamilyDeleted: () => void;
}) {
  // A collaborator change shows at once and is then confirmed against the saved records.
  const { refresh, update } = useFamilyUpdates(data.family.id);
  const nameOnTree = (personId: string | null) => {
    const person = personId && data.people.find((item) => item.id === personId);
    return person ? getPersonDisplayName(person) : "";
  };
  const roleOptions = [
    {
      key: "owner",
      label: "Owner",
      count: data.roles.filter((member) => member.role === "owner").length,
    },
    {
      key: "editor",
      label: "Editor",
      count: data.roles.filter((member) => member.role === "editor").length,
    },
    {
      key: "viewer",
      label: "Viewer",
      count: data.roles.filter((member) => member.role === "viewer").length,
    },
  ];
  return (
    <section>
      <PageHeading
        eyebrow="THE PEOPLE YOU WELCOME IN"
        title="Family relatives"
        description="Share your family space with people you trust. Owners invite relatives and choose what they can do."
        icon={<UsersRound className="size-5" />}
      >
        {permissions.canManageCollaborators && (
          <Button
            className="h-11 rounded-xl shadow-none"
            onClick={() => onOpen({ mode: "invite" })}
          >
            <MailPlus /> Invite a relative
          </Button>
        )}
      </PageHeading>
      <div className="mb-7 grid grid-cols-1 gap-3 sm:grid-cols-3">
        {roleOptions.map((item) => (
          <div
            key={item.key}
            className="flex items-center gap-3 rounded-2xl border border-border bg-card p-4"
          >
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-secondary text-primary">
              <RoleIcon role={item.key} />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-semibold">{item.label}</p>
              <p className="text-xs text-muted-foreground">
                {item.count} {item.count === 1 ? "relative" : "relatives"}
              </p>
            </div>
          </div>
        ))}
      </div>
      <div className="grid grid-cols-1 gap-7 xl:grid-cols-[minmax(0,1fr)_minmax(0,0.85fr)]">
        <section className="min-w-0 rounded-2xl border border-border bg-card p-5 sm:p-7">
          <div className="mb-5 flex items-center gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-secondary text-primary">
              <UsersRound className="size-5" />
            </span>
            <div className="min-w-0">
              <h2 className="font-semibold">In this family space</h2>
              <p className="mt-0.5 text-xs text-muted-foreground">
                People who can see your shared family records.
              </p>
            </div>
          </div>
          <div className="divide-y divide-border">
            {data.roles.map((member) => {
              const memberProfile = data.memberProfiles.find((item) => item.id === member.user_id);
              const memberName = memberProfile?.display_name || "Family relative";
              const treeName = nameOnTree(member.person_id);
              return (
                <div key={member.id} className="py-4">
                  <div className="flex items-center gap-3">
                    <span className="grid size-10 shrink-0 place-items-center overflow-hidden rounded-full bg-secondary text-sm font-semibold text-secondary-foreground">
                      {memberProfile?.avatar_storage_path ? (
                        <PrivateImage
                          path={memberProfile.avatar_storage_path}
                          alt=""
                          fallback={memberProfile.display_name.slice(0, 1).toUpperCase() || "R"}
                          className="size-full object-cover"
                        />
                      ) : (
                        memberProfile?.display_name?.slice(0, 1).toUpperCase() || "R"
                      )}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="wrap-anywhere text-sm font-semibold sm:truncate">
                        {memberName}
                        {member.user_id === userId && (
                          <span className="ml-2 text-xs font-normal text-muted-foreground">
                            You
                          </span>
                        )}
                      </p>
                      <p className="text-xs capitalize text-muted-foreground">{member.role}</p>
                      <p className="mt-0.5 wrap-anywhere text-xs text-muted-foreground">
                        {treeName ? `On the tree: ${treeName}` : "Not linked to the tree yet"}
                      </p>
                    </div>
                    {member.role === "owner" ? (
                      <Crown className="size-4 shrink-0 text-accent-foreground" />
                    ) : member.role === "editor" ? (
                      <PencilLine className="size-4 shrink-0 text-muted-foreground" />
                    ) : (
                      <ShieldCheck className="size-4 shrink-0 text-muted-foreground" />
                    )}
                  </div>
                  {permissions.canManageCollaborators && (
                    <div className="mt-3 sm:pl-[52px]">
                      <Button
                        variant="outline"
                        className="h-11 rounded-xl shadow-none"
                        aria-label={`${treeName ? "Change" : "Choose"} who ${memberName} is on the tree`}
                        onClick={() => onOpen({ mode: "collaborator-person", memberId: member.id })}
                      >
                        <GitBranch /> {treeName ? "Change tree person" : "Link to the tree"}
                      </Button>
                    </div>
                  )}
                  {permissions.canManageCollaborators &&
                    member.user_id !== userId &&
                    member.role !== "owner" && (
                      <div>
                        <CollaboratorControls
                          member={member}
                          name={memberName}
                          onRoleChanged={(role) =>
                            update("collaborators", (members) =>
                              members.map((item) =>
                                item.id === member.id ? { ...item, role } : item,
                              ),
                            )
                          }
                          onRemoved={() => {
                            update("collaborators", (members) =>
                              members.filter((item) => item.id !== member.id),
                            );
                            // They no longer host any gathering either.
                            refresh("gatherings");
                          }}
                          onStale={() => refresh("collaborators")}
                        />
                        <div className="mt-2">
                          <GiveOwnershipControl
                            familyId={data.family.id}
                            memberId={member.id}
                            name={memberName}
                            onDone={() => refresh("collaborators")}
                          />
                        </div>
                      </div>
                    )}
                </div>
              );
            })}
          </div>
        </section>
        <section className="min-w-0 rounded-2xl border border-border bg-card p-5 sm:p-7">
          <div className="mb-5 flex items-center gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-secondary text-primary">
              <MailPlus className="size-5" />
            </span>
            <div className="min-w-0">
              <h2 className="font-semibold">Private invitation links</h2>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Invitation links expire after 14 days.
              </p>
            </div>
          </div>
          {permissions.canManageCollaborators ? (
            data.invites.length ? (
              <div className="space-y-3">
                {data.invites.map((invite) => (
                  <InviteCard
                    key={invite.id}
                    invite={invite}
                    nameOnTree={nameOnTree(invite.person_id)}
                    senderIsOwner={data.roles.some(
                      (member) => member.user_id === invite.created_by && member.role === "owner",
                    )}
                    canManage={permissions.canManageCollaborators}
                    onRevoked={() =>
                      update("invites", (invites) =>
                        invites.filter((item) => item.id !== invite.id),
                      )
                    }
                    onStale={() => refresh("invites", "collaborators")}
                  />
                ))}
              </div>
            ) : (
              <div className="rounded-xl bg-secondary/60 p-4">
                <p className="text-sm font-medium">Your family space is yours alone for now.</p>
                <p className="mt-1 text-xs leading-5 text-muted-foreground">
                  Create a private invite link when you are ready to welcome another relative.
                </p>
                <Button
                  variant="outline"
                  size="sm"
                  className="mt-4 rounded-lg"
                  onClick={() => onOpen({ mode: "invite" })}
                >
                  <Plus /> Create an invite
                </Button>
              </div>
            )
          ) : (
            <p className="rounded-xl bg-secondary/60 p-4 text-sm leading-6 text-muted-foreground">
              Only your family’s Owner can create invitation links. You can still add a person to
              the family tree as an Editor.
            </p>
          )}
          <div className="mt-5 rounded-xl border border-border p-4 text-xs leading-5 text-muted-foreground">
            <span className="mb-1 inline-flex items-center gap-1.5 font-semibold text-foreground">
              <LockKeyhole className="size-3.5" /> A note about privacy
            </span>
            <br />
            Family records stay inside this family space. Viewers can read; Editors can add and
            update; only Owners manage invitations and remove records.
          </div>
        </section>
      </div>
      {permissions.canManageCollaborators && (
        <>
          <ChangeHistory key={data.family.id} data={data} />
          <FamilyPrivacyControls
            key={`privacy-${data.family.id}`}
            familyId={data.family.id}
            name={data.family.surname}
            onDeleted={onFamilyDeleted}
          />
        </>
      )}
    </section>
  );
}

/** What happened to the family's people, links and roles. Only Owners can read it. */
function ChangeHistory({ data }: { data: FamilyWorkspace }) {
  const history = useFamilyHistory(data.family.id, 30);
  return (
    <details className="mt-7 min-w-0 rounded-2xl border border-border bg-card p-5 sm:p-7">
      <summary className="min-h-11 cursor-pointer font-semibold">Recent family activity</summary>
      <p className="mb-5 mt-2 text-xs text-muted-foreground">
        The latest 30 changes to people, family links and roles. Only Owners can see this.
      </p>
      {history.data?.changes.length ? (
        <ul className="divide-y divide-border">
          {history.data.changes.map((change) => (
            <li key={change.id} className="wrap-anywhere py-3 text-sm first:pt-0">
              <span>{change.summary}</span>
              <p className="mt-0.5 text-xs text-muted-foreground">
                {data.memberProfiles.find((member) => member.id === change.actor_user_id)
                  ?.display_name || "Former family collaborator"}
                {" · "}
                {formatDate(change.created_at.slice(0, 10))}
              </p>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">
          {history.isPending
            ? "Gathering recent changes…"
            : history.isError
              ? "We couldn't load the recent changes."
              : "Nothing has changed yet."}
        </p>
      )}
      {history.isError && (
        <Button
          variant="outline"
          className="mt-4 h-11 rounded-xl"
          disabled={history.isFetching}
          onClick={() => void history.refetch()}
        >
          Try again
        </Button>
      )}
    </details>
  );
}

function InviteCard({
  invite,
  nameOnTree,
  senderIsOwner,
  canManage,
  onRevoked,
  onStale,
}: {
  invite: FamilyWorkspace["invites"][number];
  /** Who the relative will be on the tree, when the Owner has said so. */
  nameOnTree: string;
  /** An invitation stops working once the person who made it is no longer an Owner. */
  senderIsOwner: boolean;
  canManage: boolean;
  onRevoked: () => void;
  onStale: () => void;
}) {
  const expired = new Date(invite.expires_at).getTime() <= Date.now() && !invite.accepted_at;
  const status = invite.accepted_at
    ? "Accepted"
    : expired
      ? "Expired"
      : senderIsOwner
        ? "Waiting to be accepted"
        : "No longer works, because its sender isn't an Owner now";
  const copy = async () => {
    const url = `${window.location.origin}/invite/${invite.token}`;
    try {
      await navigator.clipboard.writeText(url);
      toast.success("Invitation link copied.");
    } catch {
      toast.error("Your browser couldn't copy the link. Open the invitation to copy it manually.");
    }
  };
  return (
    <article className="min-w-0 rounded-xl border border-border p-4">
      <div className="flex min-w-0 items-center justify-between gap-2">
        <p
          className="min-w-0 wrap-anywhere text-sm font-semibold sm:truncate"
          title={invite.invited_email || undefined}
        >
          {invite.invited_email || "Shared invitation link"}
        </p>
        <span className="shrink-0 rounded-full bg-secondary px-2.5 py-1 text-[10px] font-semibold capitalize text-secondary-foreground">
          {invite.role}
        </span>
      </div>
      <p className="mt-1 text-xs text-muted-foreground">
        {status} · expires {formatDate(invite.expires_at.slice(0, 10))}
      </p>
      {nameOnTree && (
        <p className="mt-1 wrap-anywhere text-xs text-muted-foreground">
          On the tree: {nameOnTree}
        </p>
      )}
      {!invite.accepted_at && !expired && (
        <div className="mt-3 flex flex-wrap gap-2">
          {senderIsOwner && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => void copy()}
              className="h-11 rounded-lg"
            >
              <Copy /> Copy invitation link
            </Button>
          )}
          {canManage && (
            <RevokeInviteButton invite={invite} onRevoked={onRevoked} onStale={onStale} />
          )}
        </div>
      )}
    </article>
  );
}
