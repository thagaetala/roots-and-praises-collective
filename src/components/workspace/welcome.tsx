import { Check, LogOut, MailPlus, TreePine } from "lucide-react";
import { DeleteAccountControl } from "@/components/privacy-controls";
import { Button } from "@/components/ui/button";
import { NewFamilyForm } from "@/components/workspace-forms";
import { BrandLockup } from "@/components/workspace/shared";

/** Shown to someone who has no family space yet. */
export function FirstFamily({
  profileName,
  onCreated,
  onSignOut,
}: {
  profileName: string;
  onCreated: (familyId: string) => Promise<void>;
  onSignOut: () => void;
}) {
  return (
    <main className="min-h-screen bg-background px-5 py-8 sm:px-8">
      <div className="mx-auto max-w-3xl">
        <div className="flex items-center justify-between">
          <BrandLockup />
          <Button variant="ghost" onClick={onSignOut}>
            <LogOut className="size-4" /> Sign out
          </Button>
        </div>
        <div className="mt-12 grid gap-8 lg:grid-cols-[0.8fr_1.2fr]">
          <section className="pt-4">
            <span className="grid size-12 place-items-center rounded-2xl bg-secondary text-primary">
              <TreePine className="size-6" />
            </span>
            <p className="mt-7 text-xs font-semibold uppercase tracking-[0.14em] text-primary">
              A place to begin
            </p>
            <h1 className="heritage-display mt-3 text-5xl leading-tight">
              The best stories start with a name.
            </h1>
            <p className="mt-4 leading-7 text-muted-foreground">
              Create a private home for your family. You can grow it slowly, one person and one
              memory at a time.
            </p>
            <div className="mt-8 space-y-3 text-sm text-muted-foreground">
              <p className="flex gap-2">
                <Check className="size-4 text-primary" /> Your family becomes its own private space
              </p>
              <p className="flex gap-2">
                <Check className="size-4 text-primary" /> You begin as its Owner
              </p>
              <p className="flex gap-2">
                <Check className="size-4 text-primary" /> Your name begins the family tree
              </p>
            </div>
          </section>
          <section className="rounded-3xl border border-border bg-card p-5 shadow-sm sm:p-8">
            <div className="mb-6">
              <p className="text-xs font-semibold uppercase tracking-[0.13em] text-muted-foreground">
                First, your family
              </p>
              <h2 className="heritage-display mt-2 text-3xl">Give your story a home.</h2>
              <p className="mt-2 text-sm leading-6 text-muted-foreground">
                Start with what you know. There is no need to have everything ready.
              </p>
            </div>
            <NewFamilyForm profileName={profileName} onCreated={onCreated} />
            <DeleteAccountControl onDeleted={onSignOut} />
          </section>
        </div>
      </div>
    </main>
  );
}

export function EmptyInvitation({ onBack }: { onBack: () => void }) {
  return (
    <main className="grid min-h-screen place-items-center bg-background px-5">
      <section className="w-full max-w-md rounded-3xl border border-border bg-card p-7 text-center">
        <span className="mx-auto grid size-12 place-items-center rounded-2xl bg-secondary text-primary">
          <MailPlus className="size-5" />
        </span>
        <h1 className="heritage-display mt-5 text-3xl">Your invitation could not be accepted.</h1>
        <p className="mt-2 text-sm leading-6 text-muted-foreground">
          Sign in with the invited email, or ask your relative for a fresh link.
        </p>
        <Button className="mt-5 rounded-xl" onClick={onBack}>
          Return to sign in
        </Button>
      </section>
    </main>
  );
}
