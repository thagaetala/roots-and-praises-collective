import { Link } from "@tanstack/react-router";
import { BrandMark } from "@/components/brand-mark";
import type { ReactNode } from "react";

export function LegalLinks() {
  return (
    <nav aria-label="Legal information" className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
      <Link to="/privacy" className="font-medium text-primary underline underline-offset-4">
        Privacy Policy
      </Link>
      <Link to="/terms" className="font-medium text-primary underline underline-offset-4">
        Terms of Service
      </Link>
    </nav>
  );
}

export function LegalPage({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="min-h-screen bg-background text-foreground">
      <header className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-4 px-5 py-6 sm:px-8">
        <Link to="/" className="flex items-center gap-3 font-semibold tracking-[0.13em]">
          <BrandMark className="size-10" /> SETLOGO
        </Link>
        <Link
          to="/"
          className="inline-flex min-h-11 items-center text-sm font-medium text-primary underline-offset-4 hover:underline"
        >
          ◀ Back to Setlogo
        </Link>
      </header>
      <article className="mx-auto max-w-4xl wrap-anywhere px-5 pb-16 pt-6 sm:px-8 sm:pt-10">
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-primary">
          Legal information
        </p>
        <h1 className="heritage-display mt-3 text-4xl leading-tight sm:text-5xl">{title}</h1>
        <p className="mt-5 wrap-anywhere text-base leading-7 text-muted-foreground">
          Setlogo · THAGA E TALA CONSULTING
          <br />
          Registration number: 2026/010743/07
        </p>
        <p className="mt-4 text-sm leading-6 text-muted-foreground">
          Effective date: 26 December 2026
          <br />
          Last updated: 26 December 2026
        </p>
        <div className="mt-8 space-y-8 rounded-3xl border border-border bg-card p-5 text-base leading-7 sm:p-9 [&_a]:text-primary [&_a]:underline [&_a]:underline-offset-4 [&_h2]:text-foreground [&_li]:pl-1 [&_p]:mt-3 [&_ul]:mt-3 [&_ul]:list-disc [&_ul]:space-y-2 [&_ul]:pl-5">
          {children}
        </div>
        <p className="mt-6 text-sm leading-6 text-muted-foreground">
          These documents are tailored to Setlogo and POPIA. Have a qualified South African legal
          practitioner review them before commercial scale.
        </p>
        <footer className="mt-10 border-t border-border pt-6">
          <LegalLinks />
        </footer>
      </article>
    </main>
  );
}

export function LegalSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="heritage-display text-2xl leading-tight sm:text-3xl">{title}</h2>
      {children}
    </section>
  );
}
