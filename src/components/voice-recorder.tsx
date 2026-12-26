import { Headphones, LoaderCircle, Mic2, Pause, RotateCcw, Square } from "lucide-react";
import { useRef, useState } from "react";
import { FormError } from "@/components/form-fields";
import { Button } from "@/components/ui/button";
import { usePageLink } from "@/hooks/use-private-file";
import type { VoiceRecording } from "@/hooks/use-voice-recorder";

const clock = (seconds: number) =>
  [Math.floor(seconds / 60), seconds % 60].map((part) => String(part).padStart(2, "0")).join(":");

const bigButton = "h-14 w-full rounded-xl text-base [&_svg]:size-5";

/** Records a voice with a few large buttons, then plays it back before it is saved. */
export function VoiceRecorder({
  recorder,
  file,
  onDelete,
  instead,
}: {
  recorder: VoiceRecording;
  /** The finished recording, which is not stored yet. */
  file: File | null;
  onDelete: () => void;
  /** What to do when this device can't record, as a full sentence. */
  instead: string;
}) {
  const { state } = recorder;
  if (state === "recording" || state === "paused") {
    const paused = state === "paused";
    return (
      <div className="rounded-2xl bg-secondary/60 p-4 text-center">
        <p role="status" className="flex items-center justify-center gap-2 font-semibold">
          <span
            className={`size-3 shrink-0 rounded-full ${paused ? "bg-muted-foreground" : "bg-destructive motion-safe:animate-pulse"}`}
          />
          {paused ? "Paused" : "Recording…"}
        </p>
        <p role="timer" aria-label="Time recorded" className="my-3 text-5xl tabular-nums">
          {clock(recorder.seconds)}
        </p>
        <div className="grid gap-3 min-[420px]:grid-cols-2">
          <Button
            type="button"
            autoFocus
            variant="outline"
            className={bigButton}
            onClick={paused ? recorder.resume : recorder.pause}
          >
            {paused ? <Mic2 /> : <Pause />} {paused ? "Resume" : "Pause"}
          </Button>
          <Button type="button" className={bigButton} onClick={recorder.stop}>
            <Square className="fill-current" /> Finished
          </Button>
        </div>
      </div>
    );
  }
  if (file)
    return (
      <>
        <FormError message={recorder.problem} />
        <ListenBack file={file} length={clock(recorder.seconds)} onDelete={onDelete} />
      </>
    );
  const asking = state === "asking";
  return (
    <div className="space-y-3">
      <p className="rounded-xl bg-secondary/60 p-4 text-sm leading-6 text-secondary-foreground">
        Ask permission before you begin: “Gogo / Malume, may I record your voice so our family can
        keep this story safe inside our private Setlogo space?”
      </p>
      <Button type="button" className={bigButton} disabled={asking} onClick={recorder.start}>
        {asking ? <LoaderCircle className="animate-spin" /> : <Mic2 />}
        {asking ? "Waiting for the microphone…" : "Start recording"}
      </Button>
      <p role="status" className="text-sm leading-6 text-muted-foreground">
        {asking
          ? "If you are asked about the microphone, choose Allow."
          : "Sit somewhere quiet, close to the person speaking. You can pause at any time."}
      </p>
      <FormError message={recorder.problem && `${recorder.problem} ${instead}`} />
    </div>
  );
}

function ListenBack({
  file,
  length,
  onDelete,
}: {
  file: File;
  length: string;
  onDelete: () => void;
}) {
  const player = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [asking, setAsking] = useState(false);
  const link = usePageLink(file);
  return (
    <div className="space-y-3 rounded-2xl bg-secondary/60 p-4">
      <p role="status" className="text-center">
        <span className="font-semibold">Your recording is ready ({length}).</span> It isn’t saved
        yet.
      </p>
      <Button
        type="button"
        autoFocus
        variant="outline"
        className={bigButton}
        onClick={() => {
          if (playing) player.current?.pause();
          else void player.current?.play().catch(() => setPlaying(false));
        }}
      >
        {playing ? <Pause /> : <Headphones />} {playing ? "Pause listening" : "Listen back"}
      </Button>
      {link && (
        <audio
          ref={player}
          controls
          src={link}
          className="w-full"
          aria-label="Your new recording"
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onEnded={() => setPlaying(false)}
        />
      )}
      {asking ? (
        <div role="group" aria-labelledby="delete-recording" className="space-y-3">
          <p id="delete-recording" className="text-sm leading-6">
            Delete this recording and start again? It can’t be brought back.
          </p>
          <div className="grid gap-3 min-[420px]:grid-cols-2">
            <Button
              type="button"
              autoFocus
              variant="outline"
              className="h-12 rounded-xl"
              onClick={() => setAsking(false)}
            >
              Keep it
            </Button>
            <Button
              type="button"
              variant="destructive"
              className="h-12 rounded-xl"
              onClick={onDelete}
            >
              Yes, delete it
            </Button>
          </div>
        </div>
      ) : (
        <Button
          type="button"
          variant="ghost"
          className="h-12 w-full rounded-xl"
          onClick={() => setAsking(true)}
        >
          <RotateCcw /> Record again
        </Button>
      )}
    </div>
  );
}
