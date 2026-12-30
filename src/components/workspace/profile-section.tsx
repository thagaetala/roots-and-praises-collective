import { CircleUserRound, LockKeyhole, LogOut, PencilLine } from "lucide-react";
import { FeedbackLink } from "@/components/feedback-link";
import { DeleteAccountControl } from "@/components/privacy-controls";
import { LegalLinks } from "@/components/legal-page";
import { PrivateImage } from "@/components/private-file";
import { Button, buttonVariants } from "@/components/ui/button";
import { PageHeading } from "@/components/workspace/shared";
import type { FamilyWorkspace, Profile } from "@/hooks/use-family-workspace";

export function ProfileSection({
  profile,
  photoPath,
  data,
  onEdit,
  onSignOut,
}: {
  profile: Profile | null;
  photoPath: string | null;
  data: FamilyWorkspace;
  onEdit: () => void;
  onSignOut: () => void;
}) {
  return (
    <section>
      <PageHeading
        eyebrow="A LITTLE ABOUT YOU"
        title="My profile"
        description="Your account profile is separate from the stories your family keeps."
        icon={<CircleUserRound className="size-5" />}
      >
        <Button variant="outline" className="h-11 rounded-xl" onClick={onEdit}>
          <PencilLine /> Edit my profile
        </Button>
      </PageHeading>
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,0.85fr)]">
        <section className="rounded-3xl border border-border bg-card p-6 sm:p-9">
          <div className="flex items-center gap-5">
            {photoPath ? (
              <PrivateImage
                path={photoPath}
                alt="Your profile"
                fallback={profile?.display_name.slice(0, 1).toUpperCase() || "R"}
                className="size-[72px] shrink-0 rounded-full border border-border object-cover"
              />
            ) : (
              <span className="grid size-[72px] shrink-0 place-items-center rounded-full bg-secondary text-2xl font-semibold text-secondary-foreground">
                {profile?.display_name.slice(0, 1).toUpperCase() || "R"}
              </span>
            )}
            <div className="min-w-0">
              <p className="text-xs font-semibold uppercase tracking-[0.13em] text-primary">
                Shown to family collaborators
              </p>
              <h2 className="heritage-display mt-1 wrap-anywhere text-2xl sm:text-3xl">
                {profile?.display_name || "Your name"}
              </h2>
            </div>
          </div>
          <div className="mt-7 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="rounded-xl bg-secondary/55 p-4">
              <p className="text-xs text-muted-foreground">Current family role</p>
              <p className="mt-1 capitalize font-semibold">{data.role}</p>
            </div>
            <div className="rounded-xl bg-secondary/55 p-4">
              <p className="text-xs text-muted-foreground">Family space</p>
              <p className="mt-1 wrap-anywhere font-semibold">
                {data.family.surname || "Our family"}
              </p>
            </div>
          </div>
          <div className="mt-7 border-t border-border pt-6">
            <h3 className="font-semibold">Early Access feedback</h3>
            <p className="mt-1 text-sm leading-6 text-muted-foreground">
              Was anything confusing, or not working as you expected? Tell us on WhatsApp.
            </p>
            <FeedbackLink
              className={buttonVariants({
                variant: "outline",
                className: "mt-4 h-12 rounded-xl max-sm:w-full",
              })}
            />
          </div>
        </section>
        <section className="rounded-3xl border border-border bg-card p-6 sm:p-8">
          <span className="grid size-11 place-items-center rounded-xl bg-secondary text-primary">
            <LockKeyhole className="size-5" />
          </span>
          <h2 className="heritage-display mt-4 text-2xl">Kept for your family.</h2>
          <p className="mt-2 leading-6 text-muted-foreground">
            Your profile name and photo are visible to relatives in families you share. Your
            heritage records stay private to their own family collaborators.
          </p>
          <Button variant="outline" className="mt-6 rounded-xl" onClick={onSignOut}>
            <LogOut /> Sign out
          </Button>
          <DeleteAccountControl onDeleted={onSignOut} />
          <div className="mt-6 border-t border-border pt-5">
            <LegalLinks />
          </div>
        </section>
      </div>
    </section>
  );
}
