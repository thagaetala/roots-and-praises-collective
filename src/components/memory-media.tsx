import { useId, useState } from "react";
import { ArrowRight, Camera, FileText, PencilLine } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { PersonChips } from "@/components/person-chips";
import { PrivateAudio, PrivateDocument, PrivateImage } from "@/components/private-file";
import { SourceBadges } from "@/components/source-badges";
import type { FamilyWorkspace } from "@/hooks/use-family-workspace";
import {
  eventDateOf,
  formatHeritageDate,
  languageTag,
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
  return (
    <Dialog>
      <DialogTrigger
        aria-label={`See larger: ${name}`}
        className="block size-full cursor-zoom-in outline-hidden focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
      >
        <PrivateImage
          path={item.thumb_storage_path ?? item.web_storage_path}
          alt={name}
          fallback={<Camera className="size-9 text-primary" />}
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
        <PrivateImage
          path={item.web_storage_path}
          alt={name}
          fallback={<Camera className="size-9 text-primary" />}
          className="mx-auto max-h-[78svh] min-h-40 max-w-full rounded-xl object-contain"
        />
      </DialogContent>
    </Dialog>
  );
}

export function DocumentLink({ item }: { item: MediaItem }) {
  return (
    <PrivateDocument
      path={item.web_storage_path}
      className="flex w-full min-h-11 items-center gap-3 rounded-xl border border-border bg-card p-3 text-sm hover:bg-secondary/50"
    >
      <FileText className="size-4 shrink-0 text-primary" />
      <span className="min-w-0 flex-1 truncate">{memoryTitle(item, "Family document")}</span>
      <ArrowRight className="size-4 shrink-0 text-muted-foreground" />
    </PrivateDocument>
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
  onEdit,
}: {
  history: FamilyWorkspace["histories"][number];
  data: MemoryData;
  on?: Person;
  onOpenPerson: (personId: string) => void;
  /** Left out for relatives who can only read, and where recordings aren't edited. */
  onEdit?: () => void;
}) {
  const [transcriptOpen, setTranscriptOpen] = useState(false);
  const transcriptId = useId();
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
  const chips = { photoPaths: data.personPhotos, onOpenPerson };
  const about = history.summary;
  return (
    <article className="wrap-anywhere rounded-2xl border border-border bg-card p-4">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
        <p className="min-w-0 text-sm font-semibold">{history.title}</p>
        {onEdit && (
          <Button
            variant="outline"
            className="h-11 rounded-xl"
            aria-label={`Edit recording details: ${history.title}`}
            onClick={onEdit}
          >
            <PencilLine /> Edit
          </Button>
        )}
      </div>
      <div className="mt-2">
        <SourceBadges languageCode={history.language_code} sourceCode={history.source_type_code} />
      </div>
      {parts.length > 0 && (
        <p className="mt-2 flex flex-wrap gap-1.5 text-xs">
          {parts.map((part) => (
            <span key={part} className="rounded-full bg-secondary px-2 py-1">
              {part}
            </span>
          ))}
        </p>
      )}
      {about && (
        <p className="mt-3 whitespace-pre-line text-sm leading-6 text-muted-foreground">{about}</p>
      )}
      <p className="mt-2 text-xs text-muted-foreground">
        Shared by {contributor}
        {recorded ? ` · recorded ${recorded}` : ""}
        {history.recorded_location
          ? ` · ${recorded ? "at" : "recorded at"} ${history.recorded_location}`
          : ""}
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
      {recording && (
        <PrivateAudio
          path={recording.web_storage_path}
          className="mt-3"
          label={`Play recording: ${history.title}`}
        />
      )}
      {history.transcript && (
        <>
          <Button
            variant="outline"
            className="mt-3 h-11 rounded-xl"
            aria-expanded={transcriptOpen}
            aria-controls={transcriptId}
            onClick={() => setTranscriptOpen(!transcriptOpen)}
          >
            <FileText /> {transcriptOpen ? "Hide transcript" : "Read the transcript"}
          </Button>
          <p
            id={transcriptId}
            hidden={!transcriptOpen}
            lang={languageTag(history.language_code)}
            className="mt-3 whitespace-pre-line border-l-2 border-primary/30 pl-4 leading-7"
          >
            {history.transcript}
          </p>
        </>
      )}
    </article>
  );
}
