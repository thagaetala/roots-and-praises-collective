import { useMutation } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import { LoaderCircle, Trash2, UserMinus } from "lucide-react";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { FormError } from "@/components/workspace-forms";
import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";

type FamilyInvite = Database["public"]["Tables"]["family_invites"]["Row"];
type FamilyMember = Database["public"]["Tables"]["family_roles"]["Row"];

// A write the access rules refuse changes no rows and reports no error, so each
// one below reads back the rows it changed. `false` means nothing matched.

function ConfirmButton({
  trigger,
  title,
  description,
  confirmLabel,
  errorMessage,
  action,
  onDone,
}: {
  trigger: ReactNode;
  title: string;
  description: ReactNode;
  confirmLabel: string;
  errorMessage: string;
  action: () => Promise<boolean>;
  onDone: (changed: boolean) => void;
}) {
  const [open, setOpen] = useState(false);
  const mutation = useMutation({
    mutationFn: action,
    onSuccess: (changed) => {
      setOpen(false);
      onDone(changed);
    },
  });
  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        if (mutation.isPending) return;
        mutation.reset();
        setOpen(next);
      }}
    >
      <AlertDialogTrigger asChild>{trigger}</AlertDialogTrigger>
      <AlertDialogContent className="max-h-[90vh] wrap-anywhere w-[calc(100%-2rem)] overflow-y-auto rounded-2xl p-5 sm:rounded-2xl sm:p-7">
        <AlertDialogHeader className="min-w-0 text-left">
          <AlertDialogTitle className="heritage-display wrap-anywhere text-2xl">
            {title}
          </AlertDialogTitle>
          <AlertDialogDescription className="wrap-anywhere leading-6">
            {description}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <FormError message={mutation.isError ? errorMessage : ""} />
        <AlertDialogFooter className="gap-2 sm:space-x-0">
          <AlertDialogCancel disabled={mutation.isPending} className="mt-0 h-11 rounded-xl">
            Cancel
          </AlertDialogCancel>
          <AlertDialogAction
            disabled={mutation.isPending}
            onClick={(event) => {
              // Stay open until the change is saved, so a failure can be shown here.
              event.preventDefault();
              mutation.mutate();
            }}
            className="h-11 rounded-xl bg-destructive text-destructive-foreground shadow-none hover:bg-destructive/90"
          >
            {mutation.isPending && <LoaderCircle className="animate-spin" />}
            {confirmLabel}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

export function RevokeInviteButton({
  invite,
  onRevoked,
  onStale,
}: {
  invite: FamilyInvite;
  onRevoked: () => void;
  onStale: () => void;
}) {
  return (
    <ConfirmButton
      trigger={
        <Button
          size="sm"
          variant="outline"
          aria-label={`Revoke invitation for ${invite.invited_email || "shared link"}`}
          className="h-11 rounded-lg text-destructive hover:text-destructive"
        >
          <Trash2 /> Revoke
        </Button>
      }
      title="Revoke this invitation?"
      description={
        invite.invited_email
          ? `The link for ${invite.invited_email} will stop working straight away. You can invite them again later.`
          : "This shared link will stop working straight away for anyone who has it. You can create a new one later."
      }
      confirmLabel="Revoke invitation"
      errorMessage="We couldn't revoke this invitation. The link may still work. Please try again."
      action={async () => {
        // Never delete one accepted a moment ago: the relative has already joined.
        const { data, error } = await supabase
          .from("family_invites")
          .delete()
          .eq("id", invite.id)
          .is("accepted_at", null)
          .select("id");
        if (error) throw error;
        return data.length > 0;
      }}
      onDone={(changed) => {
        if (changed) {
          onRevoked();
          toast.success("Invitation revoked. The link no longer works.");
        } else {
          onStale();
          toast.error(
            "This invitation has just been accepted or was already revoked. The list is being refreshed.",
          );
        }
      }}
    />
  );
}

export function CollaboratorControls({
  member,
  name,
  onRoleChanged,
  onRemoved,
  onStale,
}: {
  member: FamilyMember;
  name: string;
  onRoleChanged: (role: string) => void;
  onRemoved: () => void;
  onStale: () => void;
}) {
  const staleMessage = `${name}'s access has changed since this page opened. The list is being refreshed.`;
  const roleChange = useMutation({
    mutationFn: async (role: string) => {
      const { data, error } = await supabase
        .from("family_roles")
        .update({ role })
        .eq("id", member.id)
        .select("role");
      if (error) throw error;
      return data[0]?.role;
    },
    onSuccess: (role) => {
      if (!role) {
        onStale();
        toast.error(staleMessage);
        return;
      }
      onRoleChanged(role);
      toast.success(
        role === "editor"
          ? `${name} is now an Editor and can add and update records.`
          : `${name} is now a Viewer and can only read records.`,
      );
    },
    onError: () => toast.error(`We couldn't change ${name}'s role. Please try again.`),
  });

  return (
    <div className="mt-3 flex flex-wrap gap-2 sm:pl-[52px]">
      <select
        aria-label={`Role for ${name}`}
        value={roleChange.isPending ? roleChange.variables : member.role}
        disabled={roleChange.isPending}
        onChange={(event) => roleChange.mutate(event.target.value)}
        className="h-11 min-w-0 flex-1 rounded-xl border border-input bg-background px-3 text-base outline-hidden focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60 sm:max-w-40 sm:text-sm"
      >
        <option value="editor">Editor</option>
        <option value="viewer">Viewer</option>
      </select>
      <ConfirmButton
        trigger={
          <Button
            variant="outline"
            aria-label={`Remove ${name}`}
            disabled={roleChange.isPending}
            className="h-11 rounded-xl text-destructive shadow-none hover:text-destructive"
          >
            <UserMinus /> Remove
          </Button>
        }
        title={`Remove ${name}?`}
        description={`${name} will no longer be able to open this family space. Their Heritage Roots account is not deleted, and everything they added here stays. If they still have an unused invitation link, revoke that too, or they could use it to come back.`}
        confirmLabel="Remove from family"
        errorMessage={`We couldn't remove ${name}. They may still have access. Please try again.`}
        action={async () => {
          const { data, error } = await supabase
            .from("family_roles")
            .delete()
            .eq("id", member.id)
            .select("id");
          if (error) throw error;
          return data.length > 0;
        }}
        onDone={(changed) => {
          if (changed) {
            onRemoved();
            toast.success(`${name} no longer has access to this family space.`);
          } else {
            onStale();
            toast.error(staleMessage);
          }
        }}
      />
    </div>
  );
}
