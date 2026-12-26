import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { Crown, LoaderCircle, PencilLine, ShieldCheck } from "lucide-react";
import { BrandMark } from "@/components/brand-mark";

export function PageHeading({
  eyebrow,
  title,
  description,
  icon,
  children,
}: {
  eyebrow: string;
  title: string;
  description: string;
  icon: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className="mb-7 grid grid-cols-1 gap-4 sm:grid-cols-[minmax(20rem,1fr)_auto] sm:items-end">
      <div className="min-w-0">
        <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-primary">
          {icon}
          {eyebrow}
        </p>
        <h1 className="heritage-display mt-2 text-4xl sm:text-5xl">{title}</h1>
        <p className="mt-3 max-w-3xl leading-7 text-muted-foreground">{description}</p>
      </div>
      <div className="flex flex-wrap gap-2">{children}</div>
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  copy,
  action,
}: {
  icon: ReactNode;
  title: string;
  copy: string;
  action?: ReactNode;
}) {
  return (
    <div className="grid min-h-72 place-items-center rounded-3xl border border-dashed border-border bg-card/50 px-6 py-10 text-center">
      <div className="max-w-md">
        <span className="mx-auto grid size-12 place-items-center rounded-2xl bg-secondary text-primary">
          {icon}
        </span>
        <h2 className="heritage-display mt-4 text-2xl">{title}</h2>
        <p className="mt-2 leading-6 text-muted-foreground">{copy}</p>
        {action && <div className="mt-5">{action}</div>}
      </div>
    </div>
  );
}

export function LoadingPage({ label }: { label: string }) {
  return (
    <main className="grid min-h-screen place-items-center bg-background">
      <div className="flex items-center gap-3 rounded-full border border-border bg-card px-5 py-3 text-sm text-muted-foreground">
        <LoaderCircle className="size-4 animate-spin text-primary" />
        {label}
      </div>
    </main>
  );
}

export function BrandLockup({ inverse = false }: { inverse?: boolean }) {
  return (
    <Link
      to="/"
      className={`flex w-fit items-center gap-3 ${inverse ? "text-sidebar-foreground" : "text-foreground"}`}
    >
      <BrandMark className="size-10" />
      <span className="text-[13px] font-semibold tracking-[0.13em]">HERITAGE ROOTS</span>
    </Link>
  );
}

export function RoleIcon({ role }: { role: string }) {
  return role === "owner" ? (
    <Crown className="size-3.5" />
  ) : role === "editor" ? (
    <PencilLine className="size-3.5" />
  ) : (
    <ShieldCheck className="size-3.5" />
  );
}
