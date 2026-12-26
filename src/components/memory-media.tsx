import { ArrowRight, Camera, FileText } from "lucide-react";
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { PersonChips } from "@/components/person-chips";
import type { FamilyWorkspace } from "@/hooks/use-family-workspace";
import {
  eventDateOf,
  formatHeritageDate,
  memoryTitle,
  pickPeople,
  type Person,
} from "@/lib/heritage-data";

type MediaItem = FamilyWorkspace["media"][number];
/** The parts of a family that its photos and recordings name. */
export type MemoryData = Pick<
  FamilyWorkspace,
  "people" | "personPhotos" | "media" | "histories" | "memberProfiles"
>;

/** A photo that fills its frame and opens larger when chosen. */
export function MemoryPhoto({ item }: { item: MediaItem }) {
  const name = memoryTitle(item);
  if (!item.signedUrl)
    return (
      <div className="grid size-full place-items-center text-primary">
        <Camera className="size-9" />
      </div>
    );
  return (
    <Dialog>
      <DialogTrigger
        aria-label={`See larger: ${name}`}
        className="block size-full cursor-zoom-in outline-hidden focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
      >
        <img
          src={item.thumbUrl ?? item.signedUrl}
          alt={name}
          loading="lazy"
          width={640}
          height={480}
          className="size-full object-cover"
        />
      </DialogTrigger>
      <DialogContent
        aria-describedby={undefined}
        className="max-h-[95svh] w-[calc(100%-1.5rem)] max-w-5xl overflow-y-auto rounded-2xl p-4 sm:p-6"
      >
        <DialogTitle className="heritage-display wrap-anywhere pr-8 text-xl leading-snug">
          {name}
        </DialogTitle>
        <img
          src={item.signedUrl}
          alt={name}
          className="mx-auto max-h-[78svh] max-w-full rounded-xl object-contain"
        />
      </DialogContent>
    </Dialog>
  );
}

export function DocumentLink({ item }: { item: MediaItem }) {
  return (
    <a
      href={item.signedUrl ?? undefined}
      target="_blank"
      rel="noreferrer"
      className="flex min-h-11 items-center gap-3 rounded-xl border border-border bg-card p-3 text-sm hover:bg-secondary/50"
    >
      <FileText className="size-4 shrink-0 text-primary" />
      <span className="min-w-0 flex-1 truncate">{memoryTitle(item, "Family document")}</span>
      <ArrowRight className="size-4 shrink-0 text-muted-foreground" />
    </a>
  );
}

/**
 * A recording with who told the story kept apart from who it mentions. On someone's profile,
 * `on` is that person: their own part is said in words and only the others are linked.
 */
export function OralHistoryCard({
  history,
  data,
  on,
  onOpenPerson,
}: {
  history: FamilyWorkspace["histories"][number];
  data: MemoryData;
  on?: Person;
  onOpenPerson: (personId: string) => void;
}) {
  const recording = data.media.find((item) => item.id === history.media_id);
  const contributor =
    data.memberProfiles.find((member) => member.id === history.created_by)?.display_name ||
    "A family relative";
  const recorded = recording ? formatHeritageDate(eventDateOf(recording)) : "";
  const others = data.people.filter((person) => person.id !== on?.id);
  const parts = on
    ? [
        history.storyteller_person_id === on.id ? "Told this story" : "",
        history.person_ids.includes(on.id) ? "Mentioned in this story" : "",
      ].filter(Boolean)
    : [];
  const chips = { photoUrls: data.personPhotos, onOpenPerson };
  return (
    <article className="wrap-anywhere rounded-2xl border border-border bg-card p-4">
      <p className="text-sm font-semibold">{history.title}</p>
      {parts.length > 0 && (
        <p className="mt-2 flex flex-wrap gap-1.5 text-xs">
          {parts.map((part) => (
            <span key={part} className="rounded-full bg-secondary px-2 py-1">
              {part}
            </span>
          ))}
        </p>
      )}
      {history.summary && <p className="mt-1 text-sm text-muted-foreground">{history.summary}</p>}
      <p className="mt-2 text-xs text-muted-foreground">
        Shared by {contributor}
        {recorded ? ` · recorded ${recorded}` : ""}
      </p>
      <PersonChips
        label="Told by"
        people={pickPeople(others, [history.storyteller_person_id])}
        {...chips}
      />
      <PersonChips
        label={parts.length ? "Also mentions" : "Mentions"}
        people={pickPeople(others, history.person_ids)}
        {...chips}
      />
      {recording?.signedUrl && (
        <audio
          controls
          preload="none"
          src={recording.signedUrl}
          className="mt-3 w-full"
          aria-label={`Play recording: ${history.title}`}
        />
      )}
    </article>
  );
}
