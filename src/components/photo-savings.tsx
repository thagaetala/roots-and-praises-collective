import { LoaderCircle } from "lucide-react";
import { useEffect, useState } from "react";
import { canShrink, describeSaving, preparePhoto, type PhotoEdges } from "@/lib/heritage-files";

/** Makes chosen photos smaller while the form is filled in, and says how much data that saves. */
export function PhotoSavings({
  files,
  edges,
}: {
  /** Kept in state by the form, so the same list is not prepared twice. */
  files: File[];
  edges: PhotoEdges;
}) {
  const [sizes, setSizes] = useState({ files, ready: 0, before: 0, after: 0 });
  const photos = files.filter(canShrink);
  useEffect(() => {
    let closed = false;
    const prepare = async () => {
      let [ready, before, after] = [0, 0, 0];
      setSizes({ files, ready, before, after });
      // One at a time: a phone can run out of memory with several large photos open.
      for (const photo of files.filter(canShrink)) {
        const copies = await preparePhoto(photo, edges);
        if (closed) return;
        ready += 1;
        before += photo.size;
        after += copies.reduce((total, copy) => total + copy.size, 0);
        setSizes({ files, ready, before, after });
      }
    };
    void prepare();
    return () => {
      closed = true;
    };
  }, [files, edges]);

  const done = sizes.files === files && sizes.ready === photos.length;
  return (
    <p role="status" className={photos.length ? "text-sm leading-6" : "sr-only"}>
      {photos.length > 0 &&
        (done ? (
          describeSaving(sizes.before, sizes.after)
        ) : (
          <span className="flex items-center gap-2">
            <LoaderCircle className="size-4 shrink-0 animate-spin text-primary" />
            {photos.length === 1
              ? "Making your photo smaller…"
              : `Making your ${photos.length} large photos smaller…`}
          </span>
        ))}
    </p>
  );
}
