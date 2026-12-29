import emblem from "@/assets/setlogo-emblem.png.asset.json";
import { cn } from "@/lib/utils";

export function BrandMark({ className }: { className?: string }) {
  return (
    <img
      src={emblem.url}
      alt=""
      aria-hidden="true"
      width={512}
      height={512}
      loading="eager"
      decoding="async"
      className={cn("block shrink-0 object-contain", className)}
    />
  );
}
