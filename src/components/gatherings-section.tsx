import { useMutation } from "@tanstack/react-query";
import type { ReactNode } from "react";
import {
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  CalendarHeart,
  House,
  Images,
  LoaderCircle,
  MailPlus,
  MapPin,
  PencilLine,
  Plus,
} from "lucide-react";
import { toast } from "sonner";
import { controlClass } from "@/components/form-fields";
import { GatheringContributions } from "@/components/gathering-contributions";
import { GatheringRsvps } from "@/components/gathering-rsvps";
import { PersonPortrait } from "@/components/person-portrait";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { EmptyState, PageHeading } from "@/components/workspace/shared";
import type { DialogRequest } from "@/components/workspace/workspace-dialog";
import {
  useFamilyUpdates,
  useLiveGatherings,
  type FamilyWorkspace,
} from "@/hooks/use-family-workspace";
import { supabase } from "@/integrations/supabase/client";
import {
  currentRsvps,
  describeWhen,
  gatheringRights,
  headcount,
  isUpcoming,
  sortGatherings,
  type Gathering,
  type GatheringTab,
} from "@/lib/gatherings";
import { getPersonDisplayName } from "@/lib/heritage-data";
import type { FamilyPermissions } from "@/lib/heritage-permissions";

type SectionProps = {
  data: FamilyWorkspace;
  permissions: FamilyPermissions;
  userId: string;
  displayName: string;
  onGatheringChange: (gatheringId: string, tab?: GatheringTab) => void;
  onAlbumChange: (albumId: string) => void;
  onOpen: (dialog: DialogRequest) => void;
  onOpenPerson: (personId: string) => void;
};

export function GatheringsSection({
  gatheringId,
  tab,
  ...props
}: SectionProps & { gatheringId: string | undefined; tab: GatheringTab }) {
  const { data, permissions, onGatheringChange, onOpen } = props;
  useLiveGatherings(data.family.id);
  const { upcoming, past } = sortGatherings(data.gatherings);
  const chosen = data.gatherings.find((item) => item.id === gatheringId);
  if (chosen) return <GatheringDetail key={chosen.id} gathering={chosen} tab={tab} {...props} />;

  const plan = () => onOpen({ mode: "gathering" });
  return (
    <section>
      <PageHeading
        eyebrow="LET US KNOW ONE ANOTHER"
        title="Are Tsebaneng"
        description="Plan the next family gathering together, and remember which household hosted each year."
        icon={<CalendarHeart className="size-5" />}
      >
        {permissions.canEdit && data.gatherings.length > 0 && (
          <Button className="h-12 rounded-xl shadow-none" onClick={plan}>
            <Plus /> Plan a gathering
          </Button>
        )}
      </PageHeading>
      {data.gatherings.length ? (
        <div className="space-y-10">
          <GatheringList
            title="Coming up"
            empty="Nothing is planned yet."
            gatherings={upcoming}
            data={data}
            onView={onGatheringChange}
          />
          {past.length > 0 && (
            <GatheringList
              title={
                past.some((item) => item.status === "cancelled")
                  ? "Past and cancelled"
                  : "Past gatherings"
              }
              gatherings={past}
              data={data}
              onView={onGatheringChange}
            />
          )}
        </div>
      ) : (
        <EmptyState
          icon={<CalendarHeart />}
          title="The family will meet here."
          copy={
            permissions.canEdit
              ? "Add the date, the host family and the programme. Relatives can then answer and pledge their part."
              : "When an Owner or Editor plans a gathering, you can answer and pledge your part here."
          }
          action={
            permissions.canEdit ? (
              <Button className="h-12 rounded-xl" onClick={plan}>
                <Plus /> Plan the first gathering
              </Button>
            ) : undefined
          }
        />
      )}
    </section>
  );
}

function GatheringList({
  title,
  empty,
  gatherings,
  data,
  onView,
}: {
  title: string;
  empty?: string;
  gatherings: Gathering[];
  data: FamilyWorkspace;
  onView: (gatheringId: string) => void;
}) {
  return (
    <section aria-label={title}>
      <h2 className="heritage-display text-2xl">{title}</h2>
      {gatherings.length === 0 && <p className="mt-3 text-muted-foreground">{empty}</p>}
      <ul className="mt-4 grid grid-cols-[minmax(0,1fr)] gap-4 xl:grid-cols-2">
        {gatherings.map((gathering) => {
          const { attending } = headcount(
            currentRsvps(data.rsvps.filter((rsvp) => rsvp.gathering_id === gathering.id)),
          );
          return (
            <li key={gathering.id} className="min-w-0">
              <button
                type="button"
                onClick={() => onView(gathering.id)}
                className="group grid size-full cursor-pointer grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-3xl border border-border bg-card p-5 text-left outline-hidden transition hover:border-primary/50 focus-visible:ring-2 focus-visible:ring-ring sm:p-6"
              >
                <span className="min-w-0 wrap-anywhere">
                  <span className="block text-sm font-semibold text-primary">
                    {gathering.status === "cancelled" && "Cancelled · "}
                    {describeWhen(gathering)}
                  </span>
                  <span className="heritage-display mt-1 block text-2xl">{gathering.title}</span>
                  <span className="mt-2 block text-sm leading-6 text-muted-foreground">
                    {gathering.host_family_label
                      ? `Hosted by ${gathering.host_family_label}`
                      : "Host family still to be chosen"}
                  </span>
                  <span className="block text-sm leading-6 text-muted-foreground">
                    {[gathering.venue_name, attending > 0 && `${attending} attending`]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                </span>
                <ArrowRight className="size-5 shrink-0 text-muted-foreground transition group-hover:translate-x-1 group-hover:text-primary" />
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

const tabs: { id: GatheringTab; label: string }[] = [
  { id: "details", label: "Details" },
  { id: "rsvps", label: "RSVPs" },
  { id: "contributions", label: "Contributions" },
];

function GatheringDetail({
  gathering,
  tab,
  data,
  permissions,
  userId,
  displayName,
  onGatheringChange,
  onAlbumChange,
  onOpen,
  onOpenPerson,
}: SectionProps & { gathering: Gathering; tab: GatheringTab }) {
  const { upcoming, past } = sortGatherings(data.gatherings);
  const { canOrganise } = gatheringRights(gathering, userId, permissions.canEdit);
  const open = isUpcoming(gathering);
  const showTab = (next: string) => onGatheringChange(gathering.id, next as GatheringTab);
  return (
    <section className="min-w-0 wrap-anywhere">
      <div className="mb-4 flex min-w-0 flex-wrap items-center gap-x-4 gap-y-2">
        <Button
          variant="ghost"
          className="-ml-3 h-12 rounded-xl px-3"
          onClick={() => onGatheringChange("")}
        >
          <ArrowLeft /> All gatherings
        </Button>
        {data.gatherings.length > 1 && (
          <select
            aria-label="Show another gathering"
            value={gathering.id}
            onChange={(event) => onGatheringChange(event.target.value)}
            className={`${controlClass} min-h-12 min-w-0 bg-card sm:ml-auto sm:w-72`}
          >
            {[
              { label: "Coming up", items: upcoming },
              { label: "Past", items: past },
            ].map(
              ({ label, items }) =>
                items.length > 0 && (
                  <optgroup key={label} label={label}>
                    {items.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.title}
                      </option>
                    ))}
                  </optgroup>
                ),
            )}
          </select>
        )}
      </div>

      <header className="rounded-[2rem] bg-primary px-5 py-5 text-primary-foreground sm:px-9 sm:py-8">
        <div className="flex min-h-12 items-center justify-between gap-3">
          <p className="w-fit rounded-full bg-accent px-3 py-1 text-xs font-semibold text-accent-foreground">
            {open ? "Coming up" : gathering.status === "cancelled" ? "Cancelled" : "Past gathering"}
          </p>
          {canOrganise && (
            <Button
              variant="secondary"
              className="h-12 shrink-0 rounded-xl shadow-none"
              aria-label="Edit gathering"
              onClick={() => onOpen({ mode: "gathering", gatheringId: gathering.id })}
            >
              <PencilLine /> Edit
            </Button>
          )}
        </div>
        <h1 className="heritage-display mt-3 text-3xl leading-tight sm:text-5xl">
          {gathering.title}
        </h1>
        {gathering.theme_or_motto && (
          <p className="mt-2 font-medium leading-7 sm:text-lg">“{gathering.theme_or_motto}”</p>
        )}
        <ul className="mt-3 space-y-1 text-sm leading-7 sm:text-base">
          <HeaderFact icon={<CalendarDays />}>{describeWhen(gathering)}</HeaderFact>
          {gathering.venue_name && (
            <HeaderFact icon={<MapPin />}>{gathering.venue_name}</HeaderFact>
          )}
          {gathering.host_family_label && (
            <HeaderFact icon={<House />}>Hosted by {gathering.host_family_label}</HeaderFact>
          )}
        </ul>
      </header>

      <Tabs value={tab} onValueChange={showTab} className="mt-4 sm:mt-6">
        <TabsList className="grid h-auto w-full grid-cols-[repeat(3,minmax(0,1fr))] gap-1 rounded-2xl bg-secondary p-1 text-secondary-foreground">
          {tabs.map(({ id, label }) => (
            <TabsTrigger
              key={id}
              value={id}
              className="min-h-12 min-w-0 rounded-xl px-1 text-[13px] font-semibold data-[state=active]:bg-card data-[state=active]:shadow-none sm:text-sm"
            >
              {label}
            </TabsTrigger>
          ))}
        </TabsList>
        <TabsContent value="details" className="mt-6">
          <Details
            gathering={gathering}
            data={data}
            permissions={permissions}
            unanswered={
              open &&
              !data.rsvps.some(
                (rsvp) => rsvp.gathering_id === gathering.id && rsvp.user_id === userId,
              )
            }
            onAnswer={() => showTab("rsvps")}
            onAlbumChange={onAlbumChange}
            onInvite={() => onOpen({ mode: "invite" })}
            onOpenPerson={onOpenPerson}
          />
        </TabsContent>
        <TabsContent value="rsvps" className="mt-6">
          <GatheringRsvps
            data={data}
            gathering={gathering}
            userId={userId}
            displayName={displayName}
            canEdit={permissions.canEdit}
            open={open}
            onRecord={(rsvp) =>
              onOpen({
                mode: "gathering-rsvp",
                gatheringId: gathering.id,
                ...(rsvp ? { rsvp } : {}),
              })
            }
          />
        </TabsContent>
        <TabsContent value="contributions" className="mt-6">
          <GatheringContributions
            data={data}
            gathering={gathering}
            userId={userId}
            canEdit={permissions.canEdit}
            onPledge={(kind) => onOpen({ mode: "pledge", gatheringId: gathering.id, kind })}
          />
        </TabsContent>
      </Tabs>
    </section>
  );
}

function HeaderFact({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <li className="flex gap-2.5 [&_svg]:mt-1 [&_svg]:size-5 [&_svg]:shrink-0">
      {icon}
      <span className="min-w-0">{children}</span>
    </li>
  );
}

function Details({
  gathering,
  data,
  permissions,
  unanswered,
  onAnswer,
  onAlbumChange,
  onInvite,
  onOpenPerson,
}: Pick<SectionProps, "data" | "permissions" | "onAlbumChange" | "onOpenPerson"> & {
  gathering: Gathering;
  unanswered: boolean;
  onAnswer: () => void;
  onInvite: () => void;
}) {
  const { refresh, update } = useFamilyUpdates(data.family.id);
  const host = data.people.find((person) => person.id === gathering.host_person_id);
  const organiser = data.roles.find((member) => member.user_id === gathering.host_user_id);
  const albumId = gathering.album_id;
  const createAlbum = useMutation({
    mutationFn: async () => {
      const result = await supabase.rpc("create_gathering_album", {
        p_family_id: gathering.family_id,
        p_gathering_id: gathering.id,
      });
      if (result.error) throw result.error;
      return result.data;
    },
    onSuccess: (id) => {
      update("gatherings", (gatherings) =>
        gatherings.map((item) => (item.id === gathering.id ? { ...item, album_id: id } : item)),
      );
      refresh("albums");
      toast.success("The shared photo album is ready.");
    },
    onError: () => toast.error("We couldn't create the album yet. Please try again."),
  });
  const linkClass = "h-auto min-h-12 w-full justify-start whitespace-normal rounded-xl text-left";
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-start">
      {unanswered && (
        <div className="grid grid-cols-[minmax(0,1fr)] items-center gap-3 rounded-3xl bg-accent p-5 text-accent-foreground sm:grid-cols-[minmax(0,1fr)_auto] lg:col-span-2">
          <p className="font-semibold">Your family would love to know whether you're coming.</p>
          <Button className="h-12 rounded-xl shadow-none" onClick={onAnswer}>
            Answer now <ArrowRight />
          </Button>
        </div>
      )}
      <Card title="Host family">
        <p className="heritage-display text-2xl text-primary">
          {gathering.host_family_label || "Still to be chosen"}
        </p>
        {host && (
          <button
            type="button"
            onClick={() => onOpenPerson(host.id)}
            className="flex min-h-14 w-full min-w-0 cursor-pointer items-center gap-3 rounded-2xl bg-secondary p-3 text-left outline-hidden transition hover:bg-secondary/70 focus-visible:ring-2 focus-visible:ring-ring"
          >
            <PersonPortrait
              name={getPersonDisplayName(host)}
              photoPath={host.avatar_storage_path}
              className="size-12 bg-card"
            />
            <span className="min-w-0 flex-1 font-semibold">{getPersonDisplayName(host)}</span>
            <ArrowRight className="size-4 shrink-0" />
          </button>
        )}
        {organiser && (
          <p className="text-sm leading-6 text-muted-foreground">
            Organised by {organiser.profiles?.display_name.trim() || "a family relative"}
          </p>
        )}
        {gathering.description && (
          <p className="whitespace-pre-line leading-7">{gathering.description}</p>
        )}
      </Card>
      <Card title="When and where">
        <p className="font-semibold">{describeWhen(gathering)}</p>
        <div>
          <p className="font-semibold">{gathering.venue_name || "Venue still to be decided"}</p>
          {gathering.venue_address && (
            <p className="mt-1 whitespace-pre-line leading-7 text-muted-foreground">
              {gathering.venue_address}
            </p>
          )}
        </div>
      </Card>
      <Card title="Programme">
        <p className="whitespace-pre-line leading-8">
          {gathering.programme || "The programme hasn't been written yet."}
        </p>
      </Card>
      {(permissions.canManageCollaborators || permissions.canEdit || albumId) && (
        <Card title="Bring everyone together">
          {permissions.canManageCollaborators && (
            <Button variant="outline" className={linkClass} onClick={onInvite}>
              <MailPlus /> Invite missing relatives
            </Button>
          )}
          {albumId ? (
            <Button variant="outline" className={linkClass} onClick={() => onAlbumChange(albumId)}>
              <Images /> Open the shared photo album
            </Button>
          ) : (
            permissions.canEdit && (
              <Button
                variant="outline"
                className={linkClass}
                disabled={createAlbum.isPending}
                onClick={() => createAlbum.mutate()}
              >
                {createAlbum.isPending ? <LoaderCircle className="animate-spin" /> : <Images />}
                Create shared photo album for this gathering
              </Button>
            )
          )}
        </Card>
      )}
    </div>
  );
}

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section
      aria-label={title}
      className="min-w-0 rounded-3xl border border-border bg-card p-5 sm:p-7"
    >
      <h2 className="text-sm font-semibold text-muted-foreground">{title}</h2>
      <div className="mt-3 space-y-4">{children}</div>
    </section>
  );
}
