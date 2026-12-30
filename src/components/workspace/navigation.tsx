import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { ChevronDown, LockKeyhole, LogOut, MailPlus, Menu, Plus } from "lucide-react";
import { BrandMark } from "@/components/brand-mark";
import { FeedbackLink } from "@/components/feedback-link";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { sections, type SectionId } from "@/components/workspace/sections";
import { BrandLockup, RoleIcon } from "@/components/workspace/shared";
import type { Family } from "@/hooks/use-family-workspace";

// On a phone the five everyday sections stay one tap away; the rest sit behind "More".
const phoneTabs: Record<string, string> = {
  overview: "Home",
  tree: "Tree",
  heritage: "Clan",
  memories: "Memories",
  timeline: "Timeline",
};

type SectionLinks = {
  currentSection: SectionId;
  onSectionChange: (section: string) => void;
  onNewFamily: () => void;
  onSignOut: () => void;
};
type FamilyPicker = {
  families: Family[];
  familyId: string;
  onOpenFamily: (familyId: string) => void;
};

export function Sidebar({
  families,
  familyId,
  role,
  openInvites,
  currentSection,
  onOpenFamily,
  onSectionChange,
  onNewFamily,
  onSignOut,
}: SectionLinks & FamilyPicker & { role: string; openInvites: number }) {
  return (
    <aside className="hidden min-h-screen flex-col bg-sidebar px-4 py-6 text-sidebar-foreground lg:sticky lg:top-0 lg:flex lg:h-screen">
      <BrandLockup inverse />
      <div className="mt-9 rounded-2xl border border-sidebar-border bg-sidebar-accent/70 px-4 py-3.5">
        <p className="text-[10px] font-semibold uppercase tracking-[0.15em] text-sidebar-foreground/65">
          Your family space
        </p>
        <div className="relative mt-2">
          <select
            aria-label="Choose a family"
            value={familyId}
            onChange={(event) => onOpenFamily(event.target.value)}
            className="w-full cursor-pointer appearance-none truncate bg-transparent pr-7 text-sm font-semibold text-sidebar-foreground outline-none"
          >
            {families.map((item) => (
              <option key={item.id} value={item.id} className="bg-card text-foreground">
                {item.surname || "Our family"}
              </option>
            ))}
          </select>
          <ChevronDown className="pointer-events-none absolute right-0 top-0.5 size-4 text-sidebar-foreground/65" />
        </div>
        <p className="mt-2 flex items-center gap-1.5 text-xs capitalize text-sidebar-foreground/65">
          <RoleIcon role={role} /> {role}
        </p>
      </div>
      <button
        type="button"
        onClick={onNewFamily}
        className="mt-2 flex min-h-10 items-center gap-2 rounded-xl px-3 text-xs font-medium text-sidebar-foreground/75 transition hover:bg-sidebar-accent hover:text-sidebar-foreground"
      >
        <Plus className="size-3.5" /> Add another family
      </button>

      <p className="mb-2 mt-8 px-3 text-[10px] font-semibold uppercase tracking-[0.16em] text-sidebar-foreground/50">
        KEEPING OUR STORY
      </p>
      <nav className="flex flex-col gap-1" aria-label="Family space">
        {sections.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => onSectionChange(id)}
            aria-current={currentSection === id ? "page" : undefined}
            className={`flex min-h-11 items-center gap-3 rounded-xl px-3 text-left text-sm transition ${currentSection === id ? "bg-sidebar-primary font-semibold text-sidebar-primary-foreground" : "text-sidebar-foreground/80 hover:bg-sidebar-accent hover:text-sidebar-foreground"}`}
          >
            <Icon className="size-[17px] shrink-0" />
            <span className="min-w-0 flex-1 truncate">{label}</span>
            {id === "relatives" && openInvites ? (
              <span className="grid size-5 place-items-center rounded-full bg-sidebar-primary text-[10px] font-semibold text-sidebar-primary-foreground">
                {openInvites}
              </span>
            ) : null}
          </button>
        ))}
      </nav>

      <div className="mt-auto rounded-2xl border border-sidebar-border bg-sidebar-accent/50 p-4">
        <div className="flex items-center gap-2 text-xs font-semibold text-sidebar-foreground">
          <LockKeyhole className="size-3.5" /> A private family space
        </div>
        <p className="mt-2 text-xs leading-5 text-sidebar-foreground/65">
          Only invited relatives can see these stories.
        </p>
      </div>
      <button
        type="button"
        onClick={onSignOut}
        className="mt-4 flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm text-sidebar-foreground/75 transition hover:bg-sidebar-accent hover:text-sidebar-foreground"
      >
        <LogOut className="size-[17px]" /> Sign out
      </button>
    </aside>
  );
}

export function WorkspaceHeader({
  families,
  familyId,
  profilePhoto,
  displayName,
  canInvite,
  onOpenFamily,
  onInvite,
  onOpenProfile,
}: FamilyPicker & {
  profilePhoto: string | null;
  displayName: string;
  canInvite: boolean;
  onInvite: () => void;
  onOpenProfile: () => void;
}) {
  const surname = families.find((item) => item.id === familyId)?.surname;
  return (
    <header className="sticky top-0 z-30 border-b border-border/75 bg-background/95 px-4 py-3 backdrop-blur-md sm:px-7 lg:px-10">
      <div className="mx-auto grid max-w-[1320px] grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
        <div className="flex min-w-0 items-center gap-2 overflow-hidden min-[360px]:gap-3">
          <Link to="/" className="shrink-0 lg:hidden" aria-label="Setlogo home">
            <BrandMark className="size-9" />
          </Link>
          <div className="min-w-0 max-sm:flex-1">
            {families.length > 1 ? (
              <div className="relative rounded-lg max-sm:has-[select:focus-visible]:ring-2 max-sm:has-[select:focus-visible]:ring-inset max-sm:has-[select:focus-visible]:ring-ring">
                {/* A select can't wrap its text, so phones show the name here with the select on top. */}
                <span
                  aria-hidden="true"
                  className="flex min-h-11 items-center gap-0.5 py-0.5 sm:hidden"
                >
                  <span className="line-clamp-2 min-w-0 wrap-anywhere text-[15px] min-[360px]:text-base font-semibold leading-tight">
                    {surname || "Our family"}
                  </span>
                  <ChevronDown className="size-4 shrink-0 text-muted-foreground" />
                </span>
                <select
                  aria-label="Choose a family"
                  value={familyId}
                  onChange={(event) => onOpenFamily(event.target.value)}
                  className="absolute inset-0 block size-full cursor-pointer rounded-lg bg-transparent text-base font-semibold opacity-0 outline-hidden focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring sm:static sm:h-auto sm:min-h-10 sm:max-w-[260px] sm:truncate sm:py-1 sm:opacity-100"
                >
                  {families.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.surname || "Our family"}
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <>
                <p className="hidden text-xs text-muted-foreground sm:block">YOUR FAMILY SPACE</p>
                <h1
                  className="line-clamp-2 wrap-anywhere text-base font-semibold leading-tight sm:mt-0.5 sm:block sm:truncate sm:leading-normal"
                  title={surname ? `${surname} family` : "Our family"}
                >
                  {surname || "Our family"}
                  {surname && <span className="max-sm:sr-only"> family</span>}
                </h1>
              </>
            )}
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2 sm:gap-4">
          <span className="hidden items-center gap-2 text-xs text-muted-foreground md:inline-flex">
            <span className="size-2 rounded-full bg-primary" /> Private to your relatives
          </span>
          {canInvite && (
            <Button
              size="sm"
              className="h-10 rounded-xl px-3 shadow-none sm:px-4"
              aria-label="Invite relative"
              onClick={onInvite}
            >
              <MailPlus className="size-4" />
              <span className="hidden sm:inline">Invite relative</span>
              <span className="hidden min-[360px]:inline sm:hidden">Invite</span>
            </Button>
          )}
          <button
            type="button"
            onClick={onOpenProfile}
            className="grid size-10 shrink-0 place-items-center overflow-hidden rounded-full border border-border bg-secondary text-sm font-semibold text-secondary-foreground"
            aria-label="Open my profile"
          >
            {profilePhoto ? (
              <img
                src={profilePhoto}
                alt=""
                className="size-full object-cover"
                width={40}
                height={40}
              />
            ) : (
              displayName.slice(0, 1).toUpperCase()
            )}
          </button>
        </div>
      </div>
    </header>
  );
}

export function PhoneNavigation({
  currentSection,
  onSectionChange,
  onNewFamily,
  onSignOut,
}: SectionLinks) {
  const [moreOpen, setMoreOpen] = useState(false);
  return (
    <>
      <nav
        className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-6 border-t border-border bg-background/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md lg:hidden"
        aria-label="Family space sections"
      >
        {sections
          .filter(({ id }) => phoneTabs[id])
          .map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => onSectionChange(id)}
              aria-label={label}
              aria-current={currentSection === id ? "page" : undefined}
              className={`flex min-h-14 min-w-0 cursor-pointer flex-col items-center justify-center gap-1 px-0.5 text-[11px] max-[359px]:px-0 max-[359px]:tracking-tight font-medium outline-hidden transition focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring ${currentSection === id ? "text-primary" : "text-muted-foreground"}`}
            >
              <span
                className={`grid h-7 w-11 place-items-center rounded-full ${currentSection === id ? "bg-primary text-primary-foreground" : ""}`}
              >
                <Icon className="size-[18px]" />
              </span>
              <span className="max-w-full truncate">{phoneTabs[id]}</span>
            </button>
          ))}
        <button
          type="button"
          onClick={() => setMoreOpen(true)}
          aria-label="More sections"
          aria-haspopup="dialog"
          aria-expanded={moreOpen}
          className={`flex min-h-14 min-w-0 cursor-pointer flex-col items-center justify-center gap-1 px-0.5 text-[11px] max-[359px]:px-0 max-[359px]:tracking-tight font-medium outline-hidden transition focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring ${phoneTabs[currentSection] ? "text-muted-foreground" : "text-primary"}`}
        >
          <span
            className={`grid h-7 w-11 place-items-center rounded-full ${phoneTabs[currentSection] ? "" : "bg-primary text-primary-foreground"}`}
          >
            <Menu className="size-[18px]" />
          </span>
          <span className="max-w-full truncate">More</span>
        </button>
      </nav>

      <Sheet open={moreOpen} onOpenChange={setMoreOpen}>
        <SheetContent
          side="bottom"
          className="max-h-[85svh] overflow-y-auto rounded-t-3xl px-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-6 lg:hidden"
        >
          <SheetTitle className="heritage-display text-xl">More for your family</SheetTitle>
          <SheetDescription className="sr-only">
            Other sections of your family space
          </SheetDescription>
          <div className="mt-4 grid gap-1">
            {sections
              .filter(({ id }) => !phoneTabs[id])
              .map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    setMoreOpen(false);
                    onSectionChange(id);
                  }}
                  aria-current={currentSection === id ? "page" : undefined}
                  className={`flex min-h-12 cursor-pointer items-center gap-3 rounded-xl px-3 text-left text-sm outline-hidden transition focus-visible:ring-2 focus-visible:ring-ring ${currentSection === id ? "bg-primary font-semibold text-primary-foreground" : "text-foreground hover:bg-secondary"}`}
                >
                  <Icon className="size-[18px] shrink-0" />
                  <span className="min-w-0 flex-1 truncate">{label}</span>
                </button>
              ))}
            <div className="my-2 border-t border-border" />
            <button
              type="button"
              onClick={() => {
                setMoreOpen(false);
                onNewFamily();
              }}
              className="flex min-h-12 cursor-pointer items-center gap-3 rounded-xl px-3 text-left text-sm text-foreground outline-hidden transition hover:bg-secondary focus-visible:ring-2 focus-visible:ring-ring"
            >
              <Plus className="size-[18px] shrink-0" /> Add another family
            </button>
            <FeedbackLink
              onClick={() => setMoreOpen(false)}
              className="flex min-h-12 items-center gap-3 rounded-xl px-3 text-left text-sm text-foreground outline-hidden transition hover:bg-secondary focus-visible:ring-2 focus-visible:ring-ring"
            />
            <button
              type="button"
              onClick={() => {
                setMoreOpen(false);
                onSignOut();
              }}
              className="flex min-h-12 cursor-pointer items-center gap-3 rounded-xl px-3 text-left text-sm text-foreground outline-hidden transition hover:bg-secondary focus-visible:ring-2 focus-visible:ring-ring"
            >
              <LogOut className="size-[18px] shrink-0" /> Sign out
            </button>
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}
