import { cn } from "@/lib/utils";

export function BrandMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" fill="none" aria-hidden="true" className={cn("shrink-0", className)}>
      <rect width="64" height="64" rx="20" className="fill-primary" />
      <path
        d="M32 46V30m0 7c0-7-5-12-13-14m13 7c0-7 5-12 13-14M32 30c0-6 0-10-1-14"
        className="stroke-primary-foreground"
        strokeWidth="3.5"
        strokeLinecap="round"
      />
      <circle cx="18" cy="22" r="5" className="fill-accent" />
      <circle cx="46" cy="16" r="5" className="fill-accent" />
      <circle cx="31" cy="12" r="5" className="fill-accent" />
      <path
        d="M23 51h18"
        className="stroke-primary-foreground"
        strokeWidth="3.5"
        strokeLinecap="round"
      />
    </svg>
  );
}
