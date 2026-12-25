import { useRef } from "react";
import {
  Album,
  ArrowRight,
  AudioLines,
  Camera,
  FileText,
  ImagePlus,
  LockKeyhole,
  Mic2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import type { DialogRequest } from "@/components/workspace/workspace-dialog";
import { PageHeading } from "@/components/workspace/shared";
import type { FamilyWorkspace } from "@/hooks/use-family-workspace";
import { eventDateOf, fileTitle, formatHeritageDate, type Person } from "@/lib/heritage-data";
import type { FamilyPermissions } from "@/lib/heritage-permissions";

export function MemoriesSection({
  data,
  permissions,
  albumId,
  onAlbumChange,
  onOpen,
}: {
  data: FamilyWorkspace;
  permissions: FamilyPermissions;
  albumId: string | undefined;
  onAlbumChange: (albumId: string) => void;
  onOpen: (dialog: DialogRequest) => void;
}) {
  const fileInput = useRef<HTMLInputElement>(null);
  const shownMedia = data.media.filter((item) => !albumId || item.album_id === albumId);
  const onFilesSelected = (files: FileList | null) => {
    if (!files?.length) return;
    onOpen({ mode: "upload", files: Array.from(files) });
    if (fileInput.current) fileInput.current.value = "";
  };
  return (
    <section>
      <PageHeading
        eyebrow="PHOTOGRAPHS, VOICES & LETTERS"
        title="Photos & voices"
        description="A place for the photographs, recordings and notes your family wants to keep together."
        icon={<Camera className="size-5" />}
      >
        {permissions.canEdit && (
          <Button
            variant="outline"
            className="h-11 rounded-xl"
            onClick={() => onOpen({ mode: "album" })}
          >
            <Album /> New album
          </Button>
        )}
        {permissions.canEdit && (
          <Button
            className="h-11 rounded-xl shadow-none"
            onClick={() => fileInput.current?.click()}
          >
            <ImagePlus /> Upload memories
          </Button>
        )}
        <input
          ref={fileInput}
          type="file"
          multiple
          accept="image/*,audio/*,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,.doc,.docx"
          onChange={(event) => onFilesSelected(event.currentTarget.files)}
          className="sr-only"
          aria-label="Choose family photographs, audio recordings or documents"
        />
      </PageHeading>
      <div className="mb-5 flex flex-wrap gap-2" aria-label="Filter family albums">
        <button
          type="button"
          onClick={() => onAlbumChange("")}
          aria-pressed={!albumId}
          className={`min-h-10 rounded-full px-4 text-sm font-medium ${!albumId ? "bg-primary text-primary-foreground" : "border border-border bg-card text-muted-foreground"}`}
        >
          All memories
        </button>
        {data.albums.map((album) => (
          <button
            key={album.id}
            type="button"
            onClick={() => onAlbumChange(album.id)}
            aria-pressed={albumId === album.id}
            className={`min-h-10 max-w-full wrap-anywhere rounded-full px-4 py-1.5 text-sm font-medium ${albumId === album.id ? "bg-primary text-primary-foreground" : "border border-border bg-card text-muted-foreground"}`}
          >
            {album.title}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-1 gap-7 xl:grid-cols-[minmax(0,1.25fr)_minmax(0,0.75fr)]">
        <div>
          <div className="mb-4 flex items-center justify-between">
            <h2 className="heritage-display text-2xl">Family memories</h2>
            <span className="text-xs text-muted-foreground">{shownMedia.length} kept</span>
          </div>
          {shownMedia.length ? (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 2xl:grid-cols-3">
              {shownMedia.map((item) => (
                <MemoryCard
                  key={item.id}
                  item={item}
                  album={data.albums.find((album) => album.id === item.album_id)}
                  people={data.people.filter((person) => item.person_ids.includes(person.id))}
                />
              ))}
            </div>
          ) : (
            <div className="rounded-2xl border border-dashed border-border bg-card/50 px-5 py-10 text-center">
              <span className="mx-auto grid size-12 place-items-center rounded-2xl bg-secondary text-primary">
                <ImagePlus className="size-5" />
              </span>
              <p className="heritage-display mt-4 text-xl">Every photograph has a place here.</p>
              <p className="mt-2 text-sm text-muted-foreground">
                Upload a picture, an audio recording or a family document to get started.
              </p>
              {permissions.canEdit && (
                <Button className="mt-5 rounded-xl" onClick={() => fileInput.current?.click()}>
                  <ImagePlus /> Add the first memory
                </Button>
              )}
            </div>
          )}
        </div>
        <div>
          <div className="mb-4 flex items-center justify-between">
            <h2 className="heritage-display text-2xl">Oral history vault</h2>
            <span className="text-xs text-muted-foreground">{data.histories.length} saved</span>
          </div>
          <div className="space-y-3">
            {data.histories.length ? (
              data.histories.map((history) => {
                const recording = data.media.find((item) => item.id === history.media_id);
                const contributor =
                  data.memberProfiles.find((member) => member.id === history.created_by)
                    ?.display_name || "A family relative";
                const relatives = data.people
                  .filter((person) => history.person_ids.includes(person.id))
                  .map((person) => person.full_name)
                  .join(", ");
                const recorded = recording ? formatHeritageDate(eventDateOf(recording)) : "";
                return (
                  <article
                    key={history.id}
                    className="wrap-anywhere rounded-2xl border border-border bg-card p-4"
                  >
                    <p className="text-sm font-semibold">{history.title}</p>
                    {history.summary && (
                      <p className="mt-1 text-sm text-muted-foreground">{history.summary}</p>
                    )}
                    <p className="mt-2 text-xs text-muted-foreground">
                      Shared by {contributor}
                      {relatives ? ` · about ${relatives}` : ""}
                      {recorded ? ` · recorded ${recorded}` : ""}
                    </p>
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
              })
            ) : (
              <div className="rounded-2xl border border-dashed border-border bg-card/50 p-5">
                <span className="grid size-10 place-items-center rounded-xl bg-secondary text-primary">
                  <Mic2 className="size-5" />
                </span>
                <p className="mt-3 text-sm font-medium">A voice can bring the past near.</p>
                <p className="mt-1 text-xs leading-5 text-muted-foreground">
                  Upload an audio recording to keep it in your oral history vault.
                </p>
                {permissions.canEdit && (
                  <Button
                    variant="outline"
                    size="sm"
                    className="mt-4 rounded-lg"
                    onClick={() => fileInput.current?.click()}
                  >
                    <AudioLines /> Add a recording
                  </Button>
                )}
              </div>
            )}
          </div>
          {data.media.some((item) => item.media_type === "document") && (
            <div className="mt-7">
              <h3 className="mb-3 text-sm font-semibold">Family documents</h3>
              <div className="space-y-2">
                {data.media
                  .filter((item) => item.media_type === "document")
                  .map((item) => (
                    <a
                      key={item.id}
                      href={item.signedUrl ?? undefined}
                      target="_blank"
                      rel="noreferrer"
                      className="flex items-center gap-3 rounded-xl border border-border bg-card p-3 text-sm hover:bg-secondary/50"
                    >
                      <FileText className="size-4 shrink-0 text-primary" />
                      <span className="min-w-0 flex-1 truncate">
                        {item.caption || fileTitle(item.web_storage_path) || "Family document"}
                      </span>
                      <ArrowRight className="size-4 shrink-0 text-muted-foreground" />
                    </a>
                  ))}
              </div>
            </div>
          )}
        </div>
      </div>
      <p className="mt-8 flex items-center gap-2 text-xs leading-5 text-muted-foreground">
        <LockKeyhole className="size-3.5 shrink-0" /> Every photograph, document and recording is
        stored privately for this family’s collaborators.
      </p>
    </section>
  );
}

function MemoryCard({
  item,
  album,
  people,
}: {
  item: FamilyWorkspace["media"][number];
  album: FamilyWorkspace["albums"][number] | undefined;
  people: Person[];
}) {
  const name = item.caption || fileTitle(item.web_storage_path) || "A family memory";
  const date = formatHeritageDate(eventDateOf(item));
  return (
    <article className="overflow-hidden rounded-2xl border border-border bg-card">
      <div className="aspect-[4/3] bg-secondary/60">
        {item.media_type === "photo" && item.signedUrl ? (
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
        ) : (
          <div className="grid size-full place-items-center text-primary">
            {item.media_type === "audio" ? (
              <AudioLines className="size-9" />
            ) : (
              <FileText className="size-9" />
            )}
          </div>
        )}
      </div>
      <div className="wrap-anywhere p-4">
        <div className="flex items-center justify-between gap-2">
          <p className="line-clamp-3 min-w-0 text-sm font-semibold">{name}</p>
          {item.media_type === "audio" ? (
            <AudioLines className="size-4 shrink-0 text-primary" />
          ) : item.media_type === "document" ? (
            <FileText className="size-4 shrink-0 text-primary" />
          ) : null}
        </div>
        {people.length > 0 && (
          <p className="mt-1 text-xs text-muted-foreground">
            With {people.map((person) => person.full_name).join(", ")}
          </p>
        )}
        <p className="mt-2 text-xs text-muted-foreground">
          {album?.title ?? "Family memories"}
          {date ? ` · ${date}` : ""}
        </p>
        {item.media_type === "audio" && item.signedUrl && (
          <audio
            controls
            preload="none"
            src={item.signedUrl}
            className="mt-3 w-full"
            aria-label={`Play ${name}`}
          />
        )}
        {item.media_type === "document" && item.signedUrl && (
          <a
            href={item.signedUrl}
            target="_blank"
            rel="noreferrer"
            className="mt-3 inline-flex items-center gap-2 text-sm font-medium text-primary"
          >
            Open family document <ArrowRight className="size-4" />
          </a>
        )}
      </div>
    </article>
  );
}
