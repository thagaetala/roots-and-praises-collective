import { useEffect, useRef, useState } from "react";

// Every phone and browser can play the first, so it is used wherever it can be recorded.
const recordingTypes = [
  { type: "audio/mp4;codecs=mp4a.40.2", ending: "m4a" },
  { type: "audio/webm;codecs=opus", ending: "webm" },
  { type: "audio/mp4", ending: "m4a" },
  { type: "audio/ogg;codecs=opus", ending: "ogg" },
];
// Clear speech at about 43 MB an hour.
const BITS_PER_SECOND = 96_000;
// Stops before a recording grows past the 100 MB that can be saved.
const LONGEST_MS = 2 * 60 * 60 * 1000;

/** What went wrong, and what the person can do about it. */
function microphoneProblem(reason: unknown) {
  const name = reason instanceof DOMException ? reason.name : "";
  if (name === "NotFoundError") return "No microphone was found on this device.";
  if (name === "NotReadableError")
    return "Another app is using the microphone, perhaps a call. Close it, then choose Start recording again.";
  return "The microphone is blocked. Open the site settings beside the web address, allow the microphone, then choose Start recording again.";
}

/** Records from the microphone and hands over the finished sound file, called `name`. */
export function useVoiceRecorder(onRecorded: (file: File) => void, name = "recitation") {
  const [state, setState] = useState<"idle" | "asking" | "recording" | "paused">("idle");
  const [seconds, setSeconds] = useState(0);
  const [problem, setProblem] = useState("");
  const recorder = useRef<MediaRecorder | null>(null);
  const recordedMs = useRef(0);
  const closed = useRef(false);
  const live = state === "recording" || state === "paused";

  const stop = () => {
    if (recorder.current && recorder.current.state !== "inactive") recorder.current.stop();
  };

  useEffect(() => {
    closed.current = false;
    return () => {
      // Never keep listening after the form is closed.
      closed.current = true;
      stop();
    };
  }, []);

  // Only time spent recording is counted, so a pause doesn't add to it.
  useEffect(() => {
    if (state !== "recording") return;
    const startedAt = Date.now() - recordedMs.current;
    const count = () => {
      recordedMs.current = Date.now() - startedAt;
      setSeconds(Math.floor(recordedMs.current / 1000));
    };
    const timer = setInterval(() => {
      count();
      if (recordedMs.current < LONGEST_MS) return;
      setProblem("A recording can last up to 2 hours, so this one was finished for you.");
      stop();
    }, 250);
    return () => {
      clearInterval(timer);
      count();
    };
  }, [state]);

  // A phone that falls asleep stops recording, so the screen stays on.
  useEffect(() => {
    if (!live || !("wakeLock" in navigator)) return;
    const lock = navigator.wakeLock.request("screen").catch(() => null);
    return () => void lock.then((held) => held?.release()).catch(() => {});
  }, [live]);

  const start = async () => {
    setProblem("");
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setProblem("This browser can't record sound.");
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
        onRecorded(new File(parts, `${name}.${ending ?? "m4a"}`, { type }));
      };
      recording.start();
      recorder.current = recording;
      recordedMs.current = 0;
      setSeconds(0);
      setState("recording");
    } catch (reason) {
      release();
      if (closed.current) return;
      setState("idle");
      setProblem(microphoneProblem(reason));
    }
  };

  return {
    state,
    seconds,
    problem,
    start: () => void start(),
    pause: () => {
      if (recorder.current?.state !== "recording") return;
      recorder.current.pause();
      setState("paused");
    },
    resume: () => {
      if (recorder.current?.state !== "paused") return;
      recorder.current.resume();
      setState("recording");
    },
    stop,
  };
}

export type VoiceRecording = ReturnType<typeof useVoiceRecorder>;
