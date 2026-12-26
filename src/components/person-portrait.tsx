import { PrivateImage } from "@/components/private-file";
import { cn } from "@/lib/utils";

function initialsOf(name: string) {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const first = words[0]?.[0] ?? "";
  const last = words.length > 1 ? (words[words.length - 1]?.[0] ?? "") : "";
  return (first + last).toUpperCase() || "?";
}

/** A person's round photo, or their initials when no photo has been added. */
export function PersonPortrait({
  name,
  photoPath,
  className,
}: {
  name: string;
  photoPath: string | null;
  className?: string;
}) {
  const initials = <span aria-hidden="true">{initialsOf(name)}</span>;
  return (
    <span
      className={cn(
        "grid shrink-0 place-items-center overflow-hidden rounded-full bg-secondary text-sm font-semibold text-secondary-foreground",
        className,
      )}
    >
      {photoPath ? (
        <PrivateImage
          path={photoPath}
          alt={`Photo of ${name}`}
          fallback={initials}
          className="size-full object-cover"
        />
      ) : (
        initials
      )}
    </span>
  );
}
