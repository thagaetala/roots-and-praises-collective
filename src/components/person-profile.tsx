import { useMutation } from "@tanstack/react-query";
import { useRef, useState } from "react";
import {
  CalendarDays,
  Camera,
  ChevronRight,
  Flower2,
  Link2,
  LoaderCircle,
  MapPin,
  PencilLine,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { PersonPortrait } from "@/components/person-portrait";
import { RecordRemoval } from "@/components/record-removal";
import { supabase } from "@/integrations/supabase/client";
import {
  birthOf,
  deathOf,
  describeLifeDates,
  formatHeritageDate,
  yearsBetween,
  relationshipDetailLabel,
  type FamilyLink,
  type Person,
  type Relatives,
} from "@/lib/heritage-data";

const MAX_PHOTO_BYTES = 10 * 1024 * 1024;

function relationWord(kind: keyof Relatives<Person>, gender: string) {
  const words = {
    parents: { male: "Father", female: "Mother", other: "Parent" },
    partners: { male: "Husband", female: "Wife", other: "Partner" },
    children: { male: "Son", female: "Daughter", other: "Child" },
    siblings: { male: "Brother", female: "Sister", other: "Sibling" },
  }[kind];
  return gender === "male" ? words.male : gender === "female" ? words.female : words.other;
}

const groups: { kind: keyof Relatives<Person>; title: string }[] = [
  { kind: "parents", title: "Parents" },
  { kind: "partners", title: "Partner" },
  { kind: "siblings", title: "Brothers and sisters" },
  { kind: "children", title: "Children" },
];

export function PersonProfile({
  person,
  relatives,
  photoUrls,
  canEdit,
  canDelete,
  connections,
  people,
  onEditConnection,
  onConnectionRemoved,
  onPersonDeleted,
  onOpenPerson,
  onOpenTimeline,
  onClose,
  onEdit,
  onAddConnection,
  onPhotoSaved,
}: {
  person: Person;
  relatives: Relatives<Person>;
  photoUrls: Record<string, string>;
  canEdit: boolean;
  canDelete: boolean;
  connections: FamilyLink[];
  people: Person[];
  onEditConnection: (relationship: FamilyLink) => void;
  onConnectionRemoved: () => void;
  onPersonDeleted: () => void;
  onOpenPerson: (personId: string) => void;
  onOpenTimeline: () => void;
  onClose: () => void;
  onEdit: () => void;
  onAddConnection: () => void;
  onPhotoSaved: () => void;
}) {
  const fileInput = useRef<HTMLInputElement>(null);
  const [photoOpen, setPhotoOpen] = useState(false);
  const photoUrl = photoUrls[person.id] ?? null;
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
  const hasRelatives = groups.some((group) => relatives[group.kind].length > 0);

  const savePhoto = useMutation({
    mutationFn: async (file: File) => {
      if (!file.type.startsWith("image/")) throw new Error("Please choose a photo.");
      if (file.size > MAX_PHOTO_BYTES) throw new Error("Please choose a photo smaller than 10 MB.");
      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(-80);
      const storagePath = `${person.family_id}/people/${crypto.randomUUID()}-${safeName}`;
      const { error: uploadError } = await supabase.storage
        .from("heritage-media")
        .upload(storagePath, file, { contentType: file.type, upsert: false });
      if (uploadError) throw new Error("We couldn't save that photo. Please try again.");
      const { error: saveError } = await supabase
        .from("persons")
        .update({ avatar_storage_path: storagePath })
        .eq("id", person.id);
      if (saveError) {
        await supabase.storage.from("heritage-media").remove([storagePath]);
        throw new Error("We couldn't save that photo. Please try again.");
      }
      // Editors may only remove files they uploaded, so an older photo from someone else can stay.
      if (person.avatar_storage_path)
        await supabase.storage.from("heritage-media").remove([person.avatar_storage_path]);
    },
    onSuccess: onPhotoSaved,
    onError: (reason) =>
      toast.error(reason instanceof Error ? reason.message : "We couldn't save that photo."),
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
        className="w-full max-w-full overflow-y-auto p-0 sm:max-w-md"
        aria-describedby="person-profile-summary"
      >
        <div className="border-b border-border bg-secondary/40 px-5 pb-6 pt-12 sm:px-7">
          <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-4">
            {photoUrl ? (
              <button
                type="button"
                onClick={() => setPhotoOpen((open) => !open)}
                aria-expanded={photoOpen}
                aria-label={photoOpen ? "Make the photo smaller" : "See the photo larger"}
                className="cursor-pointer rounded-full outline-hidden transition hover:opacity-90 focus-visible:ring-2 focus-visible:ring-ring"
              >
                <PersonPortrait
                  name={person.full_name}
                  photoUrl={photoUrl}
                  className="size-20 text-xl"
                />
              </button>
            ) : (
              <PersonPortrait name={person.full_name} photoUrl={null} className="size-20 text-xl" />
            )}
            <div className="min-w-0">
              <SheetTitle className="heritage-display text-2xl leading-tight break-words">
                {person.full_name}
              </SheetTitle>
              <SheetDescription id="person-profile-summary" className="mt-1">
                {[person.clan_name, person.praise_name].filter(Boolean).join(" · ") ||
                  "A branch in your family story"}
              </SheetDescription>
            </div>
          </div>
          {photoOpen && photoUrl && (
            <img
              src={photoUrl}
              alt={`Photo of ${person.full_name}`}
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
                aria-label={`Choose a photo of ${person.full_name}`}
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
                {savePhoto.isPending ? "Saving photo…" : photoUrl ? "Change photo" : "Add a photo"}
              </Button>
              <Button variant="outline" className="h-11 rounded-xl" onClick={onEdit}>
                <PencilLine /> Edit details
              </Button>
            </div>
          )}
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
                <MapPin className="mt-0.5 size-4 shrink-0 text-primary" /> {person.birth_place}
              </p>
            )}
          </section>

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
                          <li key={relative.id}>
                            <button
                              type="button"
                              onClick={() => onOpenPerson(relative.id)}
                              className="grid min-h-14 w-full cursor-pointer grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-xl border border-border bg-card p-2.5 text-left outline-hidden transition hover:border-primary/50 hover:bg-secondary/50 focus-visible:ring-2 focus-visible:ring-ring"
                            >
                              <PersonPortrait
                                name={relative.full_name}
                                photoUrl={photoUrls[relative.id] ?? null}
                                className="size-10"
                              />
                              <span className="min-w-0">
                                <span className="block truncate text-sm font-semibold text-foreground">
                                  {relative.full_name}
                                </span>
                                <span className="block truncate text-xs text-muted-foreground">
                                  {[
                                    relationWord(group.kind, relative.gender),
                                    describeLifeDates(relative),
                                  ]
                                    .filter(Boolean)
                                    .join(" · ")}
                                </span>
                              </span>
                              <ChevronRight className="size-4 text-muted-foreground" />
                            </button>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : null,
                )}
              </div>
            ) : (
              <p className="mt-3 text-sm leading-6 text-muted-foreground">
                No one is connected to {person.full_name} yet.
              </p>
            )}
            {connections.length > 0 && (
              <div className="mt-5 space-y-3">
                <h4 className="text-sm font-medium">Saved links</h4>
                {connections.map((connection) => {
                  const firstName =
                    people.find((p) => p.id === connection.person_id)?.full_name ?? "Family member";
                  const secondName =
                    people.find((p) => p.id === connection.related_person_id)?.full_name ??
                    "Family member";
                  const name = `${firstName} ${connection.relationship_type === "parent" ? "is a parent of" : "is a partner of"} ${secondName}`;
                  const details = [
                    connection.subtype === "biological" ? "" : connection.subtype,
                    connection.status === "current" ? "" : connection.status,
                    connection.certainty === "confirmed" ? "" : connection.certainty,
                  ].filter(Boolean);
                  return (
                    <div
                      key={connection.key}
                      className="min-w-0 space-y-2 rounded-xl border border-border p-3"
                    >
                      <p className="break-words text-sm">{name}</p>
                      <div className="flex flex-wrap gap-2 text-xs">
                        {details.map((detail) => (
                          <span key={detail} className="rounded-full bg-secondary px-2 py-1">
                            {relationshipDetailLabel(detail)}
                          </span>
                        ))}
                      </div>
                      {connection.notes && (
                        <p className="whitespace-pre-line break-words text-sm text-muted-foreground">
                          {connection.notes}
                        </p>
                      )}
                      {canEdit && (
                        <div className="flex flex-wrap gap-2">
                          <Button
                            variant="outline"
                            className="h-11 rounded-xl"
                            aria-label={`Edit link: ${name}`}
                            onClick={() => onEditConnection(connection)}
                          >
                            Edit
                          </Button>
                          <RecordRemoval
                            table={connection.table}
                            id={connection.id}
                            familyId={person.family_id}
                            name={name}
                            onRemoved={onConnectionRemoved}
                          />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>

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
          {canDelete && (
            <section className="border-t border-border pt-5">
              <RecordRemoval
                table="persons"
                id={person.id}
                familyId={person.family_id}
                name={person.full_name}
                onRemoved={onPersonDeleted}
              />
            </section>
          )}
        </div>
      </SheetContent>
    </Sheet>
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
