import { Link } from "@tanstack/react-router";
import { BrandMark } from "@/components/brand-mark";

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

export function LegalPage({ title }: { title: string }) {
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
      <article className="mx-auto max-w-4xl px-5 pb-16 pt-6 sm:px-8 sm:pt-10">
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-primary">
          Legal information
        </p>
        <h1 className="heritage-display mt-3 text-4xl leading-tight sm:text-5xl">{title}</h1>
        <p className="mt-5 wrap-anywhere text-base leading-7 text-muted-foreground">
          Setlogo · THAGA E TALA CONSULTING
          <br />
          Registration number: 2026/010743/07
        </p>
        <section className="mt-8 rounded-3xl border border-border bg-card p-6 sm:p-9">
          <h2 className="heritage-display text-2xl">Finalised document awaiting publication</h2>
          <p className="mt-3 text-base leading-7 text-muted-foreground">
            The finalised {title} has not yet been supplied for this page. This notice is not a
            substitute for that document.
          </p>
        </section>
        <footer className="mt-10 border-t border-border pt-6">
          <LegalLinks />
        </footer>
      </article>
    </main>
  );
}
