import emblem from "@/assets/setlogo-emblem.webp.asset.json";
import { cn } from "@/lib/utils";

export function SetlogoEmblem({
  className,
  priority = false,
}: {
  className?: string;
  priority?: boolean;
}) {
  return (
    <img
      src={emblem.url}
      alt="Setlogo — Our Family, Our Roots, Our Story"
      width={512}
      height={512}
      loading="eager"
      fetchPriority={priority ? "high" : "auto"}
      decoding="async"
      className={cn("block max-w-full object-contain", className)}
    />
  );
}
