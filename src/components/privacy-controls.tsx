import { useServerFn } from "@tanstack/react-start";
import { useMutation } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogCancel,
  AlertDialogAction,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Field, FormError, controlClass } from "@/components/form-fields";
import { deleteFamilySpace, deleteMyAccount } from "@/lib/family-privacy.functions";
import { prepareFamilyArchive, downloadFamilyArchive } from "@/lib/family-archive";
import { supabase } from "@/integrations/supabase/client";

export function GuardedAction({
  label,
  title,
  description,
  phrase,
  action,
  onDone,
}: {
  label: string;
  title: string;
  description: ReactNode;
  phrase: string;
  action: () => Promise<unknown>;
  onDone: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const mutation = useMutation({
    mutationFn: action,
    onSuccess: () => {
      setOpen(false);
      onDone();
    },
  });
  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        if (!mutation.isPending) {
          setOpen(next);
          setTyped("");
          mutation.reset();
        }
      }}
    >
      <AlertDialogTrigger asChild>
        <Button
          variant="outline"
          className="h-auto min-h-11 whitespace-normal rounded-xl text-destructive"
        >
          {label}
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent className="max-h-[90svh] w-[calc(100%-2rem)] overflow-y-auto rounded-2xl">
        <AlertDialogHeader className="text-left">
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription className="wrap-anywhere leading-6">
            {description}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <Field label={`Type ${phrase} to confirm`} htmlFor="privacy-confirmation">
          <input
            id="privacy-confirmation"
            autoComplete="off"
            className={controlClass}
            value={typed}
            disabled={mutation.isPending}
            onChange={(e) => setTyped(e.target.value)}
          />
        </Field>
        <FormError message={mutation.error instanceof Error ? mutation.error.message : ""} />
        <AlertDialogFooter>
          <AlertDialogCancel disabled={mutation.isPending}>Cancel</AlertDialogCancel>
          <AlertDialogAction
            className="h-auto min-h-11 whitespace-normal bg-destructive text-destructive-foreground hover:bg-destructive/90"
            disabled={typed !== phrase || mutation.isPending}
            onClick={(e) => {
              e.preventDefault();
              mutation.mutate();
            }}
          >
            {mutation.isPending ? "Please wait…" : label}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

export function FamilyPrivacyControls({
  familyId,
  name,
  onDeleted,
}: {
  familyId: string;
  name: string;
  onDeleted: () => void;
}) {
  const remove = useServerFn(deleteFamilySpace);
  const archive = useMutation({ mutationFn: () => prepareFamilyArchive(familyId) });
  return (
    <section className="mt-7 min-w-0 rounded-2xl border border-border bg-card p-5 sm:p-7">
      <h2 className="font-semibold">Your family’s data</h2>
      <p className="mt-2 text-sm leading-6 text-muted-foreground">
        Keep a private copy of your structured records. The JSON archive references your photos and
        recordings but does not include the files. Keep it somewhere safe.
      </p>
      <div className="mt-4 flex flex-wrap gap-3">
        {!archive.data ? (
          <Button
            variant="outline"
            className="h-auto min-h-11 whitespace-normal rounded-xl"
            disabled={archive.isPending}
            onClick={() => archive.mutate()}
          >
            {archive.isPending ? "Preparing archive…" : "Prepare family archive (JSON)"}
          </Button>
        ) : (
          <Button
            variant="outline"
            className="h-auto min-h-11 whitespace-normal rounded-xl"
            onClick={() => downloadFamilyArchive(archive.data)}
          >
            Download family archive (JSON)
          </Button>
        )}
        <GuardedAction
          label="Delete family space"
          title="Permanently delete this family space?"
          phrase={name}
          description={
            <>
              All people, stories, invitations and family files in {name} will be permanently
              removed for everyone. This cannot be undone. Download an archive first if you want to
              keep the structured records. Files are removed first; if interrupted, some files may
              already be gone. Retry to finish.
            </>
          }
          action={() => remove({ data: { familyId, name } })}
          onDone={() => {
            toast.success("Your family space and its private files have been deleted.");
            onDeleted();
          }}
        />
      </div>
      <FormError message={archive.error instanceof Error ? archive.error.message : ""} />
    </section>
  );
}

export function DeleteAccountControl({ onDeleted }: { onDeleted: () => void }) {
  const remove = useServerFn(deleteMyAccount);
  return (
    <div className="mt-6 border-t border-border pt-5">
      <h3 className="font-semibold">Your account, your choice</h3>
      <p className="mb-4 mt-2 text-sm leading-6 text-muted-foreground">
        Deleting your account removes your sign-in, profile name and profile photo. Shared family
        contributions stay credited to “Deleted account”; it does not remove you from the family
        tree. If you are a family’s only Owner, give another collaborator ownership or delete that
        family first. An anonymous reference is kept so shared records remain intact.
      </p>
      <GuardedAction
        label="Delete my account"
        title="Permanently delete your account?"
        phrase="DELETE"
        description="You will lose access to every family space. Your sign-in and profile details will be removed. Shared family records stay. This cannot be undone."
        action={() => remove({ data: { confirmation: "DELETE" } })}
        onDone={() => {
          void supabase.auth.signOut({ scope: "local" }).then(onDeleted);
        }}
      />
    </div>
  );
}

export function GiveOwnershipControl({
  familyId,
  memberId,
  name,
  onDone,
}: {
  familyId: string;
  memberId: string;
  name: string;
  onDone: () => void;
}) {
  return (
    <GuardedAction
      label="Give ownership"
      title={`Give ${name} ownership?`}
      phrase="OWNER"
      description={`${name} will be able to manage collaborators, delete records and permanently delete this family. You remain an Owner. This lets you delete your account later without leaving the family without an Owner.`}
      action={async () => {
        const result = await supabase.rpc("give_family_ownership", {
          p_family_id: familyId,
          p_member_id: memberId,
        });
        if (result.error) throw new Error(result.error.message);
      }}
      onDone={() => {
        toast.success(`${name} is now an Owner.`);
        onDone();
      }}
    />
  );
}
