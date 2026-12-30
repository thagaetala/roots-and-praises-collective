import { getPersonDisplayName } from "@/lib/heritage-data";
import { useMutation } from "@tanstack/react-query";
import { useEffect, useRef, useState, type ComponentProps } from "react";
import {
  CalendarDays,
  Camera,
  ChevronRight,
  Flower2,
  Link2,
  LoaderCircle,
  MapPin,
  MessageCircle,
  PencilLine,
  Phone,
} from "lucide-react";
import { toast } from "sonner";
import { PrivateImage } from "@/components/private-file";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import type { MemoryData } from "@/components/memory-media";
import { PersonMemories } from "@/components/person-memories";
import { KinshipLabel, KinshipPath } from "@/components/kinship";
import { MyPlace, YouBadge } from "@/components/my-place";
import { PersonPortrait } from "@/components/person-portrait";
import { RecordRemoval } from "@/components/record-removal";
import {
  labelOf,
  noLookups,
  useHeritageLookups,
  type HeritageLookups,
} from "@/hooks/use-heritage-lookups";
import { supabase } from "@/integrations/supabase/client";
import { PhotoProblem, savePortrait } from "@/lib/heritage-files";
import {
  birthOf,
  clanLabel,
  clanNamesOf,
  deathOf,
  describeLifeDates,
  formatHeritageDate,
  relationWord,
  toCallUrl,
  toWhatsAppUrl,
  yearsBetween,
  type FamilyLink,
  type Kinship,
  type Person,
  type Relatives,
  type RelativeGroup,
  type SiblingKind,
} from "@/lib/heritage-data";

// Enough for the enlarged photo in this panel on a sharp phone screen.
const PORTRAIT_EDGE = 960;

const groups: { kind: RelativeGroup; title: string }[] = [
  { kind: "parents", title: "Parents" },
  { kind: "partners", title: "Partners & Spouses" },
  { kind: "siblings", title: "Brothers and sisters" },
  { kind: "children", title: "Children" },
];

const siblingWords: Record<SiblingKind, string> = {
  full: "Full sibling",
  half: "Half-sibling",
  shared_parent: "Sibling · shared parent",
};

/** Says who a saved link joins, for the buttons and confirmations that change it. */
function describeConnection(link: FamilyLink, people: Person[]) {
  const nameOf = (id: string) =>
    getPersonDisplayName(
      people.find((person) => person.id === id) ?? { full_name: "Family member" },
    ) ?? "Family member";
  const joined = link.relationship_type === "parent" ? "is a parent of" : "is a partner of";
  return `${nameOf(link.person_id)} ${joined} ${nameOf(link.related_person_id)}`;
}

export function PersonProfile({
  person,
  data,
  relatives,
  canEdit,
  canDelete,
  connections,
  onEditConnection,
  onConnectionRemoved,
  onPersonDeleted,
  onOpenPerson,
  onOpenTimeline,
  onClose,
  onEdit,
  onAddConnection,
  onPhotoSaved,
  onMerge,
  account,
  kinship,
}: {
  person: Person;
  data: MemoryData;
  relatives: Relatives<Person>;
  canEdit: boolean;
  canDelete: boolean;
  connections: FamilyLink[];
  onEditConnection: (relationship: FamilyLink) => void;
  onConnectionRemoved: () => void;
  onPersonDeleted: () => void;
  onOpenPerson: (personId: string) => void;
  onOpenTimeline: () => void;
  onClose: () => void;
  onEdit: () => void;
  onAddConnection: () => void;
  onPhotoSaved: (file: File, bytesSent: number) => void;
  onMerge?: () => void;
  /** Who has access, so someone can say which person on the tree they are. */
  account?: Omit<ComponentProps<typeof MyPlace>, "person">;
  /** How they are related to the signed-in person, once that person is on the tree. */
  kinship?: Kinship | undefined;
}) {
  const fileInput = useRef<HTMLInputElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const shownId = useRef(person.id);
  const [photoOpen, setPhotoOpen] = useState(false);
  const { people, personPhotos: photoPaths } = data;
  const { data: lookups = noLookups } = useHeritageLookups();
  const photoPath = photoPaths[person.id] ?? null;
  // Going on to a relative starts at the top of their profile, not where the last one was left.
  useEffect(() => {
    if (shownId.current === person.id) return;
    shownId.current = person.id;
    setPhotoOpen(false);
    title.current?.focus({ preventScroll: true });
    const panel = title.current?.closest("[role=dialog]");
    if (panel) panel.scrollTop = 0;
  }, [person.id]);
  const today = new Date();
  const birth = birthOf(person);
  const death = deathOf(person);
  const born = formatHeritageDate(birth);
  const died = formatHeritageDate(death);
  const age = yearsBetween(
    birth,
    person.is_living
      ? {
          year: today.getFullYear(),
          month: today.getMonth() + 1,
          day: today.getDate(),
          precision: "exact",
        }
      : death,
  );
  const linksTo = (kind: RelativeGroup, relativeId: string) =>
    connections.filter((link) =>
      kind === "partners"
        ? link.table === "unions" &&
          (link.person_id === relativeId || link.related_person_id === relativeId)
        : link.table === "parent_child_links" &&
          ((kind === "parents" && link.person_id === relativeId) ||
            (kind === "children" && link.related_person_id === relativeId)),
    );
  const hasRelatives = groups.some((group) => relatives[group.kind].length > 0);

  const savePhoto = useMutation({
    mutationFn: (file: File) =>
      savePortrait({
        folder: `${person.family_id}/people`,
        file,
        longestEdge: PORTRAIT_EDGE,
        previousPath: person.avatar_storage_path,
        save: async (path) => {
          const { error } = await supabase
            .from("persons")
            .update({ avatar_storage_path: path })
            .eq("id", person.id)
            .select("id")
            .single();
          if (error) throw error;
        },
      }),
    onSuccess: (bytesSent, file) => onPhotoSaved(file, bytesSent),
    onError: (reason) =>
      toast.error(
        reason instanceof PhotoProblem
          ? reason.message
          : "We couldn't save that photo. Please try again.",
      ),
  });

  return (
    <Sheet
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <SheetContent
        side="right"
        className="w-full max-w-full wrap-anywhere overflow-y-auto p-0 sm:max-w-md"
        aria-describedby="person-profile-summary"
      >
        <div className="border-b border-border bg-secondary/40 px-5 pb-6 pt-12 sm:px-7">
          <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-4">
            {photoPath ? (
              <button
                type="button"
                onClick={() => setPhotoOpen((open) => !open)}
                aria-expanded={photoOpen}
                aria-label={photoOpen ? "Make the photo smaller" : "See the photo larger"}
                className="cursor-pointer rounded-full outline-hidden transition hover:opacity-90 focus-visible:ring-2 focus-visible:ring-ring"
              >
                <PersonPortrait
                  name={getPersonDisplayName(person)}
                  photoPath={photoPath}
                  className="size-20 text-xl"
                />
              </button>
            ) : (
              <PersonPortrait
                name={getPersonDisplayName(person)}
                photoPath={null}
                className="size-20 text-xl"
              />
            )}
            <div className="min-w-0">
              <SheetTitle
                ref={title}
                tabIndex={-1}
                className="heritage-display text-2xl leading-tight outline-hidden wrap-anywhere"
              >
                {getPersonDisplayName(person)}
              </SheetTitle>
              {account?.roles.some(
                (member) => member.user_id === account.userId && member.person_id === person.id,
              ) && <YouBadge className="mt-1.5" />}
              {kinship && <KinshipLabel kinship={kinship} />}
              {person.married_surname?.trim() &&
                person.married_surname.trim().toLowerCase() !==
                  (person.surname ?? "").trim().toLowerCase() && (
                  <p className="mt-2 text-sm text-muted-foreground">
                    Married surname: {person.married_surname}
                  </p>
                )}
              <SheetDescription id="person-profile-summary" className="mt-1">
                {[clanNamesOf(person), person.praise_name].filter(Boolean).join(" · ") ||
                  "A branch in your family story"}
              </SheetDescription>
            </div>
          </div>
          {kinship && (
            <KinshipPath
              key={person.id}
              kinship={kinship}
              people={people}
              onOpenPerson={onOpenPerson}
            />
          )}
          {photoOpen && photoPath && (
            <PrivateImage
              path={photoPath}
              alt={`Photo of ${getPersonDisplayName(person)}`}
              className="mt-5 max-h-[60vh] w-full rounded-2xl object-contain"
            />
          )}
          {canEdit && (
            <div className="mt-5 grid gap-2 sm:grid-cols-2">
              <input
                ref={fileInput}
                type="file"
                accept="image/*"
                className="sr-only"
                aria-label={`Choose a photo of ${getPersonDisplayName(person)}`}
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  event.target.value = "";
                  if (file) savePhoto.mutate(file);
                }}
              />
              <Button
                variant="outline"
                className="h-11 rounded-xl"
                disabled={savePhoto.isPending}
                onClick={() => fileInput.current?.click()}
              >
                {savePhoto.isPending ? <LoaderCircle className="animate-spin" /> : <Camera />}
                {savePhoto.isPending ? "Saving photo…" : photoPath ? "Change photo" : "Add a photo"}
              </Button>
              <Button variant="outline" className="h-11 rounded-xl" onClick={onEdit}>
                <PencilLine /> Edit details
              </Button>
            </div>
          )}
          {account && <MyPlace key={`place-${person.id}`} person={person} {...account} />}
        </div>

        <div className="space-y-7 px-5 py-6 sm:px-7">
          <section aria-labelledby="person-life">
            <h3
              id="person-life"
              className="text-xs font-semibold uppercase tracking-[0.13em] text-muted-foreground"
            >
              Life
            </h3>
            {born || !person.is_living ? (
              <div className="mt-3 space-y-2">
                {born && (
                  <DateRow
                    icon={<CalendarDays className="size-4" />}
                    label="Born"
                    value={born}
                    note={person.is_living && age !== null ? `${age} years old` : ""}
                    onClick={onOpenTimeline}
                  />
                )}
                {!person.is_living && (
                  <DateRow
                    icon={<Flower2 className="size-4" />}
                    label="Passed away"
                    value={died || "Date not known"}
                    note={age !== null ? `Aged ${age}` : ""}
                    onClick={onOpenTimeline}
                  />
                )}
              </div>
            ) : (
              <p className="mt-3 text-sm leading-6 text-muted-foreground">
                No dates have been added yet.
              </p>
            )}
            {person.birth_place && (
              <p className="mt-3 flex items-start gap-2 text-sm text-foreground">
                <MapPin className="mt-0.5 size-4 shrink-0 text-primary" /> Birthplace:{" "}
                {person.birth_place}
              </p>
            )}
            {person.resting_place && (
              <p className="mt-3 flex items-start gap-2 text-sm text-foreground">
                <MapPin className="mt-0.5 size-4 shrink-0 text-primary" /> Resting place:{" "}
                {person.resting_place}
              </p>
            )}
          </section>

          {person.is_living && person.phone_number && (
            <PersonContact name={getPersonDisplayName(person)} phone={person.phone_number} />
          )}

          <section aria-labelledby="person-family">
            <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
              <h3
                id="person-family"
                className="text-xs font-semibold uppercase tracking-[0.13em] text-muted-foreground"
              >
                Family connections
              </h3>
              {canEdit && (
                <Button variant="ghost" size="sm" className="h-9 gap-1.5" onClick={onAddConnection}>
                  <Link2 className="size-4" /> Add connection
                </Button>
              )}
            </div>
            {hasRelatives ? (
              <div className="mt-3 space-y-5">
                {groups.map((group) =>
                  relatives[group.kind].length ? (
                    <div key={group.kind}>
                      <p className="mb-2 text-sm font-medium text-foreground">{group.title}</p>
                      <ul className="space-y-2">
                        {relatives[group.kind].map((relative) => (
                          <li
                            key={relative.id}
                            className="overflow-hidden rounded-xl border border-border bg-card"
                          >
                            <button
                              type="button"
                              onClick={() => onOpenPerson(relative.id)}
                              className="grid min-h-14 w-full cursor-pointer grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-xl p-2.5 text-left outline-hidden transition hover:bg-secondary/50 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                            >
                              <PersonPortrait
                                name={getPersonDisplayName(relative)}
                                photoPath={photoPaths[relative.id] ?? null}
                                className="size-10"
                              />
                              <span className="min-w-0">
                                <span className="block truncate text-sm font-semibold text-foreground">
                                  {getPersonDisplayName(relative)}
                                </span>
                                <span className="block truncate text-xs text-muted-foreground">
                                  {[
                                    group.kind === "siblings"
                                      ? siblingWords[
                                          relatives.siblingKinds[relative.id] ?? "shared_parent"
                                        ]
                                      : relationWord(group.kind, relative.gender),
                                    describeLifeDates(relative),
                                  ]
                                    .filter(Boolean)
                                    .join(" · ")}
                                </span>
                              </span>
                              <ChevronRight className="size-4 text-muted-foreground" />
                            </button>
                            {linksTo(group.kind, relative.id).map((link) => (
                              <ConnectionDetails
                                key={link.key}
                                link={link}
                                name={describeConnection(link, people)}
                                lookups={lookups}
                                familyId={person.family_id}
                                canEdit={canEdit}
                                onEdit={() => onEditConnection(link)}
                                onRemoved={onConnectionRemoved}
                              />
                            ))}
                          </li>
                        ))}
                      </ul>
                      {group.kind === "siblings" && canEdit && (
                        <p className="mt-2 text-xs leading-5 text-muted-foreground">
                          Worked out from shared parents. To change this, edit the links to their
                          parents.
                        </p>
                      )}
                    </div>
                  ) : null,
                )}
              </div>
            ) : (
              <p className="mt-3 text-sm leading-6 text-muted-foreground">
                No one is connected to {getPersonDisplayName(person)} yet.
              </p>
            )}
          </section>

          <ClanAndCulture person={person} lookups={lookups} />

          {person.biography && (
            <section aria-labelledby="person-story">
              <h3
                id="person-story"
                className="text-xs font-semibold uppercase tracking-[0.13em] text-muted-foreground"
              >
                Their story
              </h3>
              <p className="mt-3 whitespace-pre-line text-sm leading-7 text-foreground">
                {person.biography}
              </p>
            </section>
          )}
          <PersonMemories person={person} data={data} onOpenPerson={onOpenPerson} />
          {canDelete && (
            <section className="border-t border-border pt-5">
              {people.length > 1 && onMerge && (
                <Button variant="outline" className="mb-4 h-12 w-full rounded-xl" onClick={onMerge}>
                  Merge duplicate
                </Button>
              )}
              <RecordRemoval
                table="persons"
                id={person.id}
                familyId={person.family_id}
                name={getPersonDisplayName(person)}
                onRemoved={onPersonDeleted}
              />
            </section>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}

/** Ways to reach a living relative, for the family's own collaborators. */
function PersonContact({ name, phone }: { name: string; phone: string }) {
  const [callUrl, chatUrl] = [toCallUrl(phone), toWhatsAppUrl(phone)];
  return (
    <section aria-labelledby="person-contact">
      <h3
        id="person-contact"
        className="text-xs font-semibold uppercase tracking-[0.13em] text-muted-foreground"
      >
        Contact
      </h3>
      <p className="mt-3 text-lg font-semibold">{phone}</p>
      {callUrl && chatUrl && (
        <div className="mt-3 grid grid-cols-[repeat(2,minmax(0,1fr))] gap-2">
          <Button asChild className="h-12 min-w-0 rounded-xl px-2 shadow-none">
            <a href={callUrl} aria-label={`Call ${name}`}>
              <Phone /> Call
            </a>
          </Button>
          <Button asChild variant="outline" className="h-12 min-w-0 rounded-xl px-2">
            <a
              href={chatUrl}
              target="_blank"
              rel="noreferrer"
              aria-label={`WhatsApp ${name} (opens in a new tab)`}
            >
              <MessageCircle /> WhatsApp
            </a>
          </Button>
        </div>
      )}
      <p className="mt-2 text-xs leading-5 text-muted-foreground">
        Only your family collaborators can see this number.
      </p>
    </section>
  );
}

/** Every clan and cultural identity someone has, side by side; none is put before the others. */
function ClanAndCulture({ person, lookups }: { person: Person; lookups: HeritageLookups }) {
  return (
    <section aria-labelledby="person-identity">
      <h3
        id="person-identity"
        className="text-xs font-semibold uppercase tracking-[0.13em] text-muted-foreground"
      >
        Clan & cultural identity
      </h3>
      {!person.clans.length && !person.cultures.length && (
        <p className="mt-3 text-sm leading-6 text-muted-foreground">
          No clan or cultural identity has been added yet.
        </p>
      )}
      {person.clans.length > 0 && (
        <ul aria-label="Clans" className="mt-3 space-y-2">
          {person.clans.map((clan) => (
            <li
              key={`${clan.clan_profile_id}-${clan.affiliation_type_code}`}
              className="rounded-xl border border-border bg-card p-3 text-sm"
            >
              <p className="font-semibold">{clanLabel(clan)}</p>
              {clan.affiliation_type_code && (
                <p className="mt-1.5 w-fit rounded-full bg-secondary px-2 py-1 text-xs">
                  {labelOf(lookups.clan_affiliation_types, clan.affiliation_type_code)}
                </p>
              )}
              {clan.totem && <p className="mt-1.5 text-muted-foreground">Totem: {clan.totem}</p>}
              {clan.surname_variants.length > 0 && (
                <p className="mt-1.5 text-muted-foreground">
                  Surname written: {clan.surname_variants.join(", ")}
                </p>
              )}
            </li>
          ))}
        </ul>
      )}
      {person.cultures.length > 0 && (
        <ul aria-label="Cultural identities" className="mt-3 flex flex-wrap gap-2">
          {person.cultures.map((culture) => (
            <li
              key={culture.affiliation_label}
              className="rounded-2xl bg-secondary px-3 py-1.5 text-sm"
            >
              {culture.affiliation_label}
              {culture.language_code && (
                <span className="text-muted-foreground">
                  {" · "}
                  {labelOf(lookups.languages, culture.language_code)}
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** One saved link to a relative: how they are connected, how sure the family is, and its controls. */
function ConnectionDetails({
  link,
  name,
  lookups,
  familyId,
  canEdit,
  onEdit,
  onRemoved,
}: {
  link: FamilyLink;
  name: string;
  lookups: HeritageLookups;
  familyId: string;
  canEdit: boolean;
  onEdit: () => void;
  onRemoved: () => void;
}) {
  const union = link.table === "unions";
  const details = [
    link.subtype
      ? labelOf(union ? lookups.union_types : lookups.parentage_types, link.subtype)
      : "Partnership type not recorded",
    link.status ? labelOf(lookups.union_statuses, link.status) : "",
    labelOf(lookups.certainty_levels, link.certainty),
    link.startYear ? `From ${link.startYear}` : "",
    link.endYear ? `Until ${link.endYear}` : "",
  ].filter(Boolean);
  return (
    <div className="space-y-2 border-t border-border p-2.5">
      <div className="flex flex-wrap gap-1.5 text-xs">
        {details.map((detail) => (
          <span key={detail} className="rounded-full bg-secondary px-2 py-1">
            {detail}
          </span>
        ))}
      </div>
      {link.notes && (
        <p className="whitespace-pre-line text-sm text-muted-foreground">{link.notes}</p>
      )}
      {canEdit && (
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            className="h-11 rounded-xl"
            aria-label={`Edit link: ${name}`}
            onClick={onEdit}
          >
            Edit
          </Button>
          <RecordRemoval
            table={link.table}
            id={link.id}
            familyId={familyId}
            name={name}
            onRemoved={onRemoved}
          />
        </div>
      )}
    </div>
  );
}

function DateRow({
  icon,
  label,
  value,
  note,
  onClick,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  note: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`${label} ${value}. See it on the family timeline`}
      className="grid min-h-14 w-full cursor-pointer grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-xl border border-border bg-card p-3 text-left outline-hidden transition hover:border-primary/50 hover:bg-secondary/50 focus-visible:ring-2 focus-visible:ring-ring"
    >
      <span className="grid size-9 place-items-center rounded-full bg-secondary text-primary">
        {icon}
      </span>
      <span className="min-w-0">
        <span className="block text-xs text-muted-foreground">{label}</span>
        <span className="block text-sm font-semibold text-foreground">
          {value}
          {note && <span className="font-normal text-muted-foreground"> · {note}</span>}
        </span>
      </span>
      <span className="text-xs text-muted-foreground">Timeline</span>
    </button>
  );
}
