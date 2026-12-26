import { useEffect, useRef, useState } from "react";

// Every phone and browser can play the first, so it is used wherever it can be recorded.
const recordingTypes = [
  { type: "audio/mp4;codecs=mp4a.40.2", ending: "m4a" },
  { type: "audio/webm;codecs=opus", ending: "webm" },
  { type: "audio/mp4", ending: "m4a" },
  { type: "audio/ogg;codecs=opus", ending: "ogg" },
];
// Clear speech at about 43 MB an hour, well inside the upload limit.
const BITS_PER_SECOND = 96_000;

/** Records from the microphone and hands over the finished sound file. */
export function useVoiceRecorder(onRecorded: (file: File) => void) {
  const [state, setState] = useState<"idle" | "asking" | "recording">("idle");
  const [seconds, setSeconds] = useState(0);
  const [problem, setProblem] = useState("");
  const recorder = useRef<MediaRecorder | null>(null);
  const closed = useRef(false);

  useEffect(() => {
    closed.current = false;
    return () => {
      // Never keep listening after the form is closed.
      closed.current = true;
      if (recorder.current?.state === "recording") recorder.current.stop();
    };
  }, []);

  useEffect(() => {
    if (state !== "recording") return;
    const startedAt = Date.now();
    setSeconds(0);
    const timer = setInterval(() => setSeconds(Math.floor((Date.now() - startedAt) / 1000)), 500);
    return () => clearInterval(timer);
  }, [state]);

  const start = async () => {
    setProblem("");
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setProblem("This browser can't record sound. Please choose a sound file instead.");
      return;
    }
    setState("asking");
    let stream: MediaStream | undefined;
    const release = () => stream?.getTracks().forEach((track) => track.stop());
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (closed.current) return release();
      const chosen = recordingTypes.find(({ type }) => MediaRecorder.isTypeSupported(type));
      const recording = new MediaRecorder(stream, {
        ...(chosen ? { mimeType: chosen.type } : {}),
        audioBitsPerSecond: BITS_PER_SECOND,
      });
      const parts: Blob[] = [];
      recording.ondataavailable = (event) => {
        if (event.data.size) parts.push(event.data);
      };
      recording.onstop = () => {
        release();
        if (closed.current) return;
        setState("idle");
        if (!parts.length) {
          setProblem("Nothing was recorded. Please try again.");
          return;
        }
        const type = (recording.mimeType || "audio/mp4").split(";")[0] ?? "";
        const ending = recordingTypes.find((known) => known.type.startsWith(type))?.ending;
        onRecorded(new File(parts, `recitation.${ending ?? "m4a"}`, { type }));
      };
      recording.start();
      recorder.current = recording;
      setState("recording");
    } catch (reason) {
      release();
      if (closed.current) return;
      setState("idle");
      setProblem(
        reason instanceof DOMException && reason.name === "NotFoundError"
          ? "No microphone was found. Please choose a sound file instead."
          : "The microphone can't be used here. Allow it for this page in your browser, or choose a sound file instead.",
      );
    }
  };

  return {
    state,
    seconds,
    problem,
    start: () => void start(),
    stop: () => recorder.current?.stop(),
  };
}

export type VoiceRecorder = ReturnType<typeof useVoiceRecorder>;
