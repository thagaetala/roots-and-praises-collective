import { AudioLines, LoaderCircle, Mic2, Square, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { controlClass, FormError } from "@/components/form-fields";
import { Button } from "@/components/ui/button";
import type { FamilyWorkspace } from "@/hooks/use-family-workspace";
import type { VoiceRecorder } from "@/hooks/use-voice-recorder";
import { memoryTitle } from "@/lib/heritage-data";
import { MAX_UPLOAD_BYTES, memoryKind } from "@/lib/heritage-files";

/** A praise's recording: one the family already keeps, or a new one that is not stored yet. */
export type Recitation = { mediaId: string } | { file: File } | null;

const clock = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;

/** A link for playing a file before it is stored. */
function useLocalLink(file: File | null) {
  const [link, setLink] = useState("");
  useEffect(() => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    setLink(url);
    return () => {
      URL.revokeObjectURL(url);
      setLink("");
    };
  }, [file]);
  return link;
}

/** Records a recitation, or takes one from the device or from the family's own recordings. */
export function RecitationField({
  value,
  onChange,
  recorder,
  media,
}: {
  value: Recitation;
  onChange: (value: Recitation) => void;
  recorder: VoiceRecorder;
  media: FamilyWorkspace["media"];
}) {
  const fileInput = useRef<HTMLInputElement>(null);
  const [problem, setProblem] = useState("");
  const file = value && "file" in value ? value.file : null;
  const kept = value && "mediaId" in value ? media.find((item) => item.id === value.mediaId) : null;
  const localLink = useLocalLink(file);
  const link = localLink || kept?.signedUrl;
  const recordings = media.filter((item) => item.media_type === "audio");

  const choose = (chosen: File | undefined) => {
    if (fileInput.current) fileInput.current.value = "";
    if (!chosen) return;
    setProblem(
      memoryKind(chosen) !== "audio"
        ? "Please choose a sound file, such as a voice note or an MP3."
        : chosen.size > MAX_UPLOAD_BYTES
          ? "Please choose a recording smaller than 100 MB."
          : "",
    );
    if (memoryKind(chosen) === "audio" && chosen.size <= MAX_UPLOAD_BYTES)
      onChange({ file: chosen });
  };

  return (
    <fieldset className="min-w-0 space-y-3 rounded-2xl border border-border p-4">
      <legend className="px-1 text-sm font-medium">Audio recitation (optional)</legend>
      {recorder.state === "recording" ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p role="status" className="flex items-center gap-2 text-sm font-medium">
            <span className="size-3 shrink-0 rounded-full bg-destructive motion-safe:animate-pulse" />
            Recording…
            <span aria-hidden className="tabular-nums">
              {clock(recorder.seconds)}
            </span>
          </p>
          <Button type="button" className="h-12 rounded-xl px-5" onClick={recorder.stop}>
            <Square className="fill-current" /> Stop recording
          </Button>
        </div>
      ) : value ? (
        <>
          <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
            <p className="flex min-w-0 items-center gap-2 text-sm">
              <AudioLines className="size-4 shrink-0 text-primary" />
              <span className="min-w-0 wrap-anywhere">
                {file
                  ? file.name.startsWith("recitation.")
                    ? "Your new recording"
                    : file.name
                  : kept
                    ? memoryTitle(kept, "A family recording")
                    : "A family recording"}
              </span>
            </p>
            <Button
              type="button"
              variant="outline"
              className="h-11 rounded-xl"
              onClick={() => onChange(null)}
            >
              <X /> Take off
            </Button>
          </div>
          {link && (
            <audio controls src={link} className="w-full" aria-label="Play the recitation" />
          )}
          {!file && (
            <p className="text-xs leading-5 text-muted-foreground">
              If you take it off here, the recording stays in Photos & voices.
            </p>
          )}
        </>
      ) : (
        <>
          <div className="grid gap-2 min-[420px]:grid-cols-2">
            <Button
              type="button"
              variant="outline"
              className="h-12 rounded-xl"
              disabled={recorder.state === "asking"}
              onClick={() => {
                setProblem("");
                recorder.start();
              }}
            >
              {recorder.state === "asking" ? <LoaderCircle className="animate-spin" /> : <Mic2 />}
              Record now
            </Button>
            <Button
              type="button"
              variant="outline"
              className="h-12 rounded-xl"
              onClick={() => fileInput.current?.click()}
            >
              <AudioLines /> Choose a sound file
            </Button>
          </div>
          {recordings.length > 0 && (
            <select
              aria-label="Use a recording your family already keeps"
              value=""
              onChange={(event) => onChange({ mediaId: event.target.value })}
              className={controlClass}
            >
              <option value="">Or use one already in Photos & voices</option>
              {recordings.map((item) => (
                <option key={item.id} value={item.id}>
                  {memoryTitle(item, "A family recording")}
                </option>
              ))}
            </select>
          )}
        </>
      )}
      <input
        ref={fileInput}
        type="file"
        accept="audio/*,.mp3,.m4a,.aac,.wav,.ogg,.opus"
        onChange={(event) => choose(event.currentTarget.files?.[0])}
        className="sr-only"
        tabIndex={-1}
        aria-label="Choose a sound file of the recitation"
      />
      <FormError message={problem || recorder.problem} />
    </fieldset>
  );
}
