import { useEffect, useRef, useState, type ReactNode } from "react";
import { LoaderCircle, Play } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { usePageLink, usePrivateFile } from "@/hooks/use-private-file";
import { cn } from "@/lib/utils";

/** A family photo, fetched when it is about to be seen. `fallback` shows until it is there. */
export function PrivateImage({
  path,
  alt,
  className,
  fallback,
}: {
  path: string;
  alt: string;
  className?: string;
  fallback?: ReactNode;
}) {
  const holder = useRef<HTMLSpanElement>(null);
  const [near, setNear] = useState(false);
  const { file, failed } = usePrivateFile(path, near);
  const link = usePageLink(file);
  useEffect(() => {
    const element = holder.current;
    if (near || !element) return;
    if (typeof IntersectionObserver === "undefined") {
      setNear(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) setNear(true);
      },
      { rootMargin: "400px" },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [near]);
  if (link) return <img src={link} alt={alt} decoding="async" className={className} />;
  return (
    <span
      ref={holder}
      {...(alt ? { role: "img", "aria-label": alt } : { "aria-hidden": true })}
      className={cn("grid place-items-center", className)}
    >
      {fallback ?? (
        <span className="text-xs">{failed ? "This photo couldn't be opened." : ""}</span>
      )}
    </span>
  );
}

/** A recording that is fetched when someone asks to hear it, then plays with the usual controls. */
export function PrivateAudio({
  path,
  label,
  className,
}: {
  path: string;
  label: string;
  className?: string;
}) {
  const [wanted, setWanted] = useState(false);
  const player = useRef<HTMLAudioElement>(null);
  const { file, failed, retry } = usePrivateFile(path, wanted);
  const link = usePageLink(wanted ? file : null);
  // The button that was pressed is gone, so keyboard users continue on the player.
  useEffect(() => {
    if (link) player.current?.focus();
  }, [link]);
  if (link)
    return (
      <audio
        ref={player}
        controls
        autoPlay
        src={link}
        className={cn("w-full", className)}
        aria-label={label}
      />
    );
  const loading = wanted && !failed;
  return (
    <div className={className}>
      <Button
        type="button"
        variant="outline"
        aria-label={label}
        aria-busy={loading}
        className="h-11 rounded-xl"
        onClick={() => {
          if (failed) retry();
          else setWanted(true);
        }}
      >
        {loading ? <LoaderCircle className="animate-spin" /> : <Play />}
        {loading ? "Getting the recording…" : failed ? "Try again" : "Play recording"}
      </Button>
      {failed && (
        <p role="alert" className="mt-2 text-sm text-destructive">
          We couldn't open this recording. Check your connection and try again.
        </p>
      )}
    </div>
  );
}

const nameOf = (path: string) =>
  path
    .split("/")
    .pop()
    ?.replace(/^[0-9a-f-]{36}-/i, "") || "family-document";

/** Opens a PDF in a new tab, or saves any other document to the device. */
export function PrivateDocument({
  path,
  className,
  children,
}: {
  path: string;
  className?: string;
  children: ReactNode;
}) {
  const isPdf = /\.pdf$/i.test(path);
  const [wanted, setWanted] = useState(false);
  const [opened, setOpened] = useState<Blob | null>(null);
  const tab = useRef<Window | null>(null);
  const waiting = useRef(false);
  const anchor = useRef<HTMLAnchorElement>(null);
  const { file, failed, retry } = usePrivateFile(path, wanted);
  const link = usePageLink(opened);
  useEffect(() => {
    // Opened only as a PDF, whatever was really stored, so nothing in it runs as part of the app.
    setOpened(file && isPdf ? new Blob([file], { type: "application/pdf" }) : file);
  }, [file, isPdf]);
  useEffect(() => {
    if (!link || !waiting.current) return;
    waiting.current = false;
    if (tab.current) tab.current.location.href = link;
    else anchor.current?.click();
    tab.current = null;
  }, [link]);
  useEffect(() => {
    if (!failed || !waiting.current) return;
    waiting.current = false;
    tab.current?.close();
    tab.current = null;
    toast.error("We couldn't open this document. Check your connection and try again.");
  }, [failed]);
  if (link)
    return (
      <a
        ref={anchor}
        href={link}
        {...(isPdf ? { target: "_blank", rel: "noreferrer" } : { download: nameOf(path) })}
        className={className}
      >
        {children}
      </a>
    );
  return (
    <button
      type="button"
      aria-busy={wanted && !failed}
      className={cn("cursor-pointer text-left", className)}
      onClick={() => {
        if (waiting.current) return;
        waiting.current = true;
        // Browsers only allow a new tab at the moment of the tap, before the file has arrived.
        tab.current = isPdf ? window.open("", "_blank") : null;
        if (tab.current) {
          tab.current.opener = null;
          tab.current.document.title = "Opening your family document…";
        }
        if (failed) retry();
        else setWanted(true);
      }}
    >
      {children}
      {wanted && !failed && <LoaderCircle className="size-4 shrink-0 animate-spin" />}
    </button>
  );
}
