import { getPersonDisplayName } from "@/lib/heritage-data";
import type { ReactNode } from "react";
import {
  ArrowRight,
  CalendarDays,
  CalendarHeart,
  AudioLines,
  BookHeart,
  Camera,
  Check,
  GitBranch,
  Heart,
  House,
  LockKeyhole,
  MailPlus,
  MapPin,
  Plus,
  UsersRound,
} from "lucide-react";
import { PrivateImage } from "@/components/private-file";
import { Button } from "@/components/ui/button";
import type { DialogRequest } from "@/components/workspace/workspace-dialog";
import type { FamilyWorkspace } from "@/hooks/use-family-workspace";
import { buildTimeline, getGenerationDepth } from "@/lib/heritage-data";
import { describeWhen, sortGatherings, type Gathering } from "@/lib/gatherings";
import type { FamilyPermissions } from "@/lib/heritage-permissions";

export function OverviewSection({
  data,
  permissions,
  displayName,
  onSectionChange,
  onOpenGathering,
  onOpen,
}: {
  data: FamilyWorkspace;
  permissions: FamilyPermissions;
  displayName: string;
  onSectionChange: (section: string) => void;
  onOpenGathering: (gatheringId: string) => void;
  onOpen: (dialog: DialogRequest) => void;
}) {
  const firstName = displayName.split(/\s+/)[0] || "Friend";
  const photoCount = data.media.filter((item) => item.media_type === "photo").length;
  const generationDepth = getGenerationDepth(data.people, data.parentLinks, data.unions);
  const checkItems = [
    { title: "Name your family", done: Boolean(data.family.surname), section: "overview" },
    { title: "Add yourself to the tree", done: Boolean(data.people.length), section: "tree" },
    {
      title: "Connect parents",
      done: Boolean(data.relationships.some((link) => link.relationship_type === "parent")),
      section: "tree",
    },
    { title: "Welcome three generations", done: generationDepth >= 2, section: "tree" },
    {
      title: "Write down your clan name",
      done: Boolean(data.clans.length),
      section: "heritage",
    },
    {
      title: "Keep a praise or family saying",
      done: Boolean(data.poetry.length),
      section: "heritage",
    },
    {
      title: "Save your first photo",
      done: Boolean(data.media.some((item) => item.media_type === "photo")),
      section: "memories",
    },
    {
      title: "Keep a voice or oral history",
      done: Boolean(data.histories.length),
      section: "memories",
    },
    { title: "Create a family story", done: Boolean(data.stories.length), section: "stories" },
    {
      title: "Invite a relative",
      done: Boolean(data.roles.length && data.roles.length > 1),
      section: "relatives",
    },
  ];
  const completed = checkItems.filter((item) => item.done).length;

  const nextGathering = sortGatherings(data.gatherings).upcoming[0];
  const recentEvents = buildTimeline(data).slice(0, 3);
  const ringStyle = {
    background: `conic-gradient(var(--color-primary) ${(completed / checkItems.length) * 360}deg, var(--color-secondary) 0deg)`,
  };
  return (
    <section className="wrap-anywhere">
      <div className="relative overflow-hidden rounded-[2rem] bg-primary px-6 py-8 text-primary-foreground sm:px-9 sm:py-10">
        <div className="absolute -right-10 -top-32 size-72 rounded-full border border-primary-foreground/10" />
        <div className="absolute -right-2 -top-20 size-52 rounded-full border border-primary-foreground/10" />
        <div
          className={`relative grid grid-cols-1 gap-6 ${data.family.cover_storage_path ? "sm:grid-cols-[minmax(0,1fr)_minmax(230px,300px)]" : ""}`}
        >
          <div className="flex min-w-0 flex-col justify-between gap-6">
            <div className="min-w-0 wrap-anywhere">
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary-foreground/65">
                {data.family.surname ? `${data.family.surname} family` : "Your family space"}
              </p>
              <h2 className="heritage-display mt-3 text-4xl leading-tight sm:text-5xl">
                Welcome home, {firstName}.
              </h2>
              {data.family.motto && (
                <p className="mt-4 max-w-2xl text-lg font-medium leading-7 text-primary-foreground">
                  “{data.family.motto}”
                </p>
              )}
              <p className="mt-3 max-w-2xl whitespace-pre-line leading-7 text-primary-foreground/75">
                {data.family.description ||
                  "Every name, every remembered word, every photograph begins to make a bigger story. Your family's space is ready when you are."}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {permissions.canEdit && (
                <Button
                  variant="secondary"
                  className="rounded-xl"
                  onClick={() => onOpen({ mode: "person" })}
                >
                  <Plus /> Add someone
                </Button>
              )}
              {permissions.canManageCollaborators && (
                <Button
                  className="rounded-xl border border-primary-foreground/25 bg-primary-foreground/10 text-primary-foreground hover:bg-primary-foreground/20"
                  onClick={() => onOpen({ mode: "invite" })}
                >
                  <MailPlus /> Invite family
                </Button>
              )}
            </div>
          </div>
          {data.family.cover_storage_path && (
            <div className="overflow-hidden rounded-2xl border border-primary-foreground/15 sm:min-h-64">
              <PrivateImage
                path={data.family.cover_storage_path}
                alt={`Cover photograph for the ${data.family.surname} family`}
                className="h-48 w-full object-cover sm:h-full sm:min-h-64"
              />
            </div>
          )}
        </div>
      </div>

      {nextGathering && (
        <NextGathering gathering={nextGathering} onView={() => onOpenGathering(nextGathering.id)} />
      )}

      <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          icon={<UsersRound />}
          label="In the family tree"
          value={data.people.length.toString()}
          note={`${data.relationships.length} connections`}
        />
        <StatCard
          icon={<Camera />}
          label="Photos and memories"
          value={data.media.length.toString()}
          note={`${photoCount} ${photoCount === 1 ? "photograph" : "photographs"}`}
        />
        <StatCard
          icon={<AudioLines />}
          label="Voices kept close"
          value={data.histories.length.toString()}
          note="Oral histories"
        />
        <StatCard
          icon={<BookHeart />}
          label="Words remembered"
          value={data.poetry.length.toString()}
          note={`${data.stories.length} family stories`}
        />
      </div>

      <div className="mt-8 grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,0.9fr)]">
        <section className="rounded-3xl border border-border bg-card p-5 sm:p-7">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.13em] text-primary">
                A gentle guide
              </p>
              <h2 className="heritage-display mt-1.5 text-3xl">Keep the story growing.</h2>
            </div>
            <span
              className="grid size-[68px] shrink-0 place-items-center rounded-full p-1"
              style={ringStyle}
            >
              <span className="grid size-full place-items-center rounded-full bg-card text-sm font-semibold">
                {completed}/{checkItems.length}
              </span>
            </span>
          </div>
          <p className="mt-2 text-sm leading-6 text-muted-foreground">
            There is no rush. Come back to a step whenever you’re ready.
          </p>
          <div className="mt-5 divide-y divide-border">
            {checkItems.map((item) => (
              <button
                key={item.title}
                type="button"
                onClick={() => {
                  if (!item.done) onSectionChange(item.section);
                }}
                className={`flex min-h-12 w-full items-center gap-3 py-2 text-left ${item.done ? "" : "group"}`}
              >
                <span
                  className={`grid size-6 shrink-0 place-items-center rounded-full border ${item.done ? "border-primary bg-primary text-primary-foreground" : "border-border text-muted-foreground"}`}
                >
                  {item.done ? (
                    <Check className="size-3.5" />
                  ) : (
                    <span className="size-1.5 rounded-full bg-border" />
                  )}
                </span>
                <span
                  className={`min-w-0 flex-1 text-sm ${item.done ? "text-muted-foreground line-through decoration-foreground/25" : "text-foreground"}`}
                >
                  {item.title}
                </span>
                {!item.done && (
                  <ArrowRight className="size-4 text-muted-foreground transition group-hover:translate-x-1 group-hover:text-primary" />
                )}
              </button>
            ))}
          </div>
        </section>

        <div className="min-w-0 space-y-6">
          <section className="rounded-3xl border border-border bg-card p-5 sm:p-7">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.13em] text-primary">
                  The story so far
                </p>
                <h2 className="heritage-display mt-1.5 text-2xl">A family's beginning.</h2>
              </div>
              <span className="grid size-11 place-items-center rounded-xl bg-secondary text-primary">
                <GitBranch className="size-5" />
              </span>
            </div>
            {data.people.length ? (
              <div className="mt-5 space-y-3">
                {data.people.slice(0, 4).map((person) => (
                  <div key={person.id} className="flex items-center gap-3">
                    <span className="grid size-9 shrink-0 place-items-center rounded-full bg-secondary text-xs font-semibold text-secondary-foreground">
                      {getPersonDisplayName(person).slice(0, 1).toUpperCase()}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold">
                        {getPersonDisplayName(person)}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {[person.birth_year, person.birth_place].filter(Boolean).join(" · ") ||
                          "Part of your family story"}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="mt-4 text-sm text-muted-foreground">
                Begin with one name, then add relatives over time.
              </p>
            )}
            <button
              type="button"
              className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-primary"
              onClick={() => onSectionChange("tree")}
            >
              Open the family tree <ArrowRight className="size-4" />
            </button>
          </section>

          <section className="rounded-3xl border border-border bg-secondary/65 p-5 sm:p-7">
            <div className="flex gap-4">
              <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-card text-primary">
                <Heart className="size-5" />
              </span>
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.13em] text-primary">
                  A saying to pass along
                </p>
                <h2 className="heritage-display mt-1.5 text-2xl">Some words stay with us.</h2>
                <p className="mt-2 text-sm leading-6 text-muted-foreground">
                  Keep the phrases, praises and promises your relatives hope the next generation
                  will remember.
                </p>
                <button
                  type="button"
                  onClick={() => onSectionChange("heritage")}
                  className="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-primary"
                >
                  Visit clan & praises <ArrowRight className="size-4" />
                </button>
              </div>
            </div>
          </section>

          {recentEvents.length > 0 && (
            <section className="rounded-3xl border border-border bg-card p-5 sm:p-7">
              <p className="text-xs font-semibold uppercase tracking-[0.13em] text-primary">
                Remembered over time
              </p>
              <h2 className="heritage-display mt-1.5 text-2xl">From the family timeline.</h2>
              <div className="mt-4 space-y-3">
                {recentEvents.slice(0, 2).map((event) => (
                  <div key={event.key} className="flex gap-3">
                    <span className="mt-1.5 size-2 shrink-0 rounded-full bg-accent-foreground/60" />
                    <div className="min-w-0 wrap-anywhere">
                      <p className="text-sm font-medium">
                        {[
                          event.title,
                          event.people.map((person) => getPersonDisplayName(person)).join(", "),
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {event.date || "Date not known"}
                        {event.location ? ` · ${event.location}` : ""}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
              <button
                type="button"
                onClick={() => onSectionChange("timeline")}
                className="mt-4 text-sm font-semibold text-primary"
              >
                See all family memories →
              </button>
            </section>
          )}
        </div>
      </div>
      <p className="mt-8 flex items-center justify-center gap-2 text-xs text-muted-foreground">
        <LockKeyhole className="size-3.5" /> Your family details are private to the people you
        invite.
      </p>
    </section>
  );
}

/** The family's next get-together, where everyone sees it first. */
function NextGathering({ gathering, onView }: { gathering: Gathering; onView: () => void }) {
  return (
    <section
      aria-labelledby="next-gathering"
      className="mt-6 grid grid-cols-[minmax(0,1fr)] gap-5 rounded-3xl bg-accent p-5 text-accent-foreground sm:p-7 md:grid-cols-[minmax(0,1fr)_auto] md:items-center"
    >
      <div className="min-w-0">
        <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.13em]">
          <CalendarHeart className="size-4 shrink-0" /> Next Are Tsebaneng
        </p>
        <h2 id="next-gathering" className="heritage-display mt-2 text-3xl">
          {gathering.title}
        </h2>
        <ul className="mt-3 space-y-2 text-sm leading-6">
          <li className="flex gap-2">
            <CalendarDays className="mt-1 size-4 shrink-0" />
            <span className="min-w-0">{describeWhen(gathering)}</span>
          </li>
          {gathering.venue_name && (
            <li className="flex gap-2">
              <MapPin className="mt-1 size-4 shrink-0" />
              <span className="min-w-0">{gathering.venue_name}</span>
            </li>
          )}
          {gathering.host_family_label && (
            <li className="flex gap-2">
              <House className="mt-1 size-4 shrink-0" />
              <span className="min-w-0">Hosted by {gathering.host_family_label}</span>
            </li>
          )}
        </ul>
      </div>
      <Button className="h-12 w-full rounded-xl shadow-none md:w-auto" onClick={onView}>
        View gathering & RSVP <ArrowRight />
      </Button>
    </section>
  );
}

function StatCard({
  icon,
  label,
  value,
  note,
}: {
  icon: ReactNode;
  label: string;
  value: string;
  note: string;
}) {
  return (
    <article className="rounded-2xl border border-border bg-card p-4 sm:p-5">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-medium text-muted-foreground">{label}</p>
        <span className="grid size-9 place-items-center rounded-xl bg-secondary text-primary">
          {icon}
        </span>
      </div>
      <p className="heritage-display mt-3 text-3xl">{value}</p>
      <p className="mt-1 text-xs text-muted-foreground">{note}</p>
    </article>
  );
}
