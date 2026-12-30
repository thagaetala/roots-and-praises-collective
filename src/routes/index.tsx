import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import {
  ArrowDownRight,
  ArrowRight,
  BookHeart,
  Check,
  Clock3,
  Leaf,
  LockKeyhole,
  UsersRound,
} from "lucide-react";
import { useEffect } from "react";
import { BrandMark } from "@/components/brand-mark";
import { LegalLinks } from "@/components/legal-page";
import { SetlogoEmblem } from "@/components/setlogo-emblem";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Setlogo — Your family's story, together" },
      {
        name: "description",
        content: "Keep the names, stories and memories that make your family yours.",
      },
      { property: "og:title", content: "Setlogo — Your family's story, together" },
      { property: "og:description", content: "A private, living home for your family's heritage." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Index,
});

const keepsakes = [
  {
    icon: UsersRound,
    title: "A tree that grows",
    copy: "Bring every generation into view, and make room for the names still to come.",
  },
  {
    icon: BookHeart,
    title: "Words worth keeping",
    copy: "Gather clan names, praise poetry and the stories only your family can tell.",
  },
  {
    icon: LockKeyhole,
    title: "Held by your family",
    copy: "A quiet, private space shared only with the relatives you welcome in.",
  },
];

function Index() {
  const navigate = useNavigate({ from: "/" });

  useEffect(() => {
    let active = true;
    void supabase.auth.getSession().then(({ data }) => {
      if (!active || !data.session) return;
      const intendedPath = sessionStorage.getItem("heritage-next") ?? "/app";
      sessionStorage.removeItem("heritage-next");
      const target = new URL(intendedPath, window.location.origin);
      if (target.origin !== window.location.origin || !target.pathname.startsWith("/")) return;
      const invite = target.searchParams.get("invite");
      void navigate({ to: "/app", search: invite ? { invite } : {} });
    });
    return () => {
      active = false;
    };
  }, [navigate]);

  return (
    <main className="min-h-screen overflow-hidden bg-background">
      <header className="mx-auto flex max-w-7xl items-center justify-between px-6 py-6 lg:px-10">
        <Link to="/" className="flex items-center gap-3 text-foreground" aria-label="Setlogo home">
          <BrandMark className="size-10" />
          <span className="text-[15px] font-semibold tracking-[0.13em]">SETLOGO</span>
        </Link>
        <nav className="flex items-center gap-3">
          <Link
            to="/auth"
            className="hidden rounded-full px-4 py-2.5 text-sm font-medium text-foreground/75 transition hover:text-foreground sm:inline-flex"
          >
            Sign in
          </Link>
          <Button asChild size="lg" className="h-11 rounded-full px-4 shadow-none sm:px-5">
            <Link to="/auth" search={{}}>
              <span className="hidden sm:inline">Begin your family story</span>
              <span className="sm:hidden">Begin</span>
              <ArrowRight aria-hidden="true" />
            </Link>
          </Button>
        </nav>
      </header>

      <section className="relative mx-auto grid max-w-7xl items-center gap-12 px-6 pb-24 pt-12 lg:grid-cols-[1.05fr_0.95fr] lg:px-10 lg:pb-32 lg:pt-20">
        <div className="relative z-10 max-w-2xl">
          <p className="mb-7 inline-flex items-center gap-2 rounded-full border border-border bg-card/80 px-4 py-2 text-xs font-semibold tracking-[0.03em] text-primary sm:text-sm">
            <span className="size-2 shrink-0 rounded-full bg-accent" /> Early Access · Founding
            Families
          </p>
          <h1 className="heritage-display max-w-[12ch] text-6xl leading-[0.98] text-foreground sm:text-7xl lg:text-[5.6rem]">
            Our stories belong <span className="text-primary">together.</span>
          </h1>
          <p className="mt-7 max-w-xl text-lg leading-8 text-muted-foreground">
            The names, praises and little remembered things that make a family. Keep them close, and
            pass them on with care.
          </p>
          <div className="mt-9 flex flex-wrap items-center gap-4">
            <Button asChild size="lg" className="h-14 rounded-full px-7 text-base shadow-none">
              <Link to="/auth" search={{}}>
                Start your family space <ArrowRight aria-hidden="true" />
              </Link>
            </Button>
            <span className="inline-flex items-center gap-2 text-sm text-muted-foreground">
              <Clock3 className="size-4" /> Begin in a few quiet minutes
            </span>
          </div>
          <div className="mt-12 flex items-center gap-3 border-t border-border pt-6 text-sm text-muted-foreground">
            <LockKeyhole className="size-4 text-primary" /> Private to your invited family, always.
          </div>
        </div>

        <div className="relative mx-auto w-full max-w-[540px] lg:ml-auto">
          <div className="absolute -inset-6 rounded-[3rem] bg-accent/20 blur-3xl" />
          <div className="heritage-paper relative overflow-hidden rounded-[2rem] border border-border/70 bg-card p-5 shadow-[0_35px_80px_-45px_oklch(0.25_0.035_142/0.35)] sm:p-8">
            <div className="flex items-start justify-between gap-5 border-b border-border/70 pb-5">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-muted-foreground">
                  An inheritance of stories
                </p>
                <h2 className="heritage-display mt-2 text-3xl text-foreground">Where we begin</h2>
              </div>
              <span className="rounded-full bg-secondary px-3 py-1.5 text-xs font-medium text-secondary-foreground">
                Family tree
              </span>
            </div>
            <div className="relative mt-7 flex min-h-[310px] flex-col items-center justify-center gap-4 overflow-hidden rounded-2xl bg-background/70 p-5 sm:p-7">
              <SetlogoEmblem priority className="h-auto w-full max-w-[200px] sm:max-w-[250px]" />
              <div className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-3 py-2 text-xs text-muted-foreground shadow-sm">
                <Leaf className="size-3.5 text-primary" /> Rooted in one another
              </div>
            </div>
            <div className="mt-5 flex items-center justify-between rounded-xl bg-secondary/60 px-4 py-3.5">
              <div className="flex items-center gap-3 text-sm text-secondary-foreground">
                <span className="grid size-9 place-items-center rounded-full bg-card text-primary">
                  <BookHeart className="size-4" />
                </span>
                A saying remembered by Gogo
              </div>
              <ArrowDownRight className="size-4 text-primary" />
            </div>
          </div>
          <div className="absolute -bottom-5 -left-4 flex items-center gap-2 rounded-full border border-border bg-card px-4 py-3 text-xs font-medium text-foreground shadow-lg sm:-left-10">
            <span className="grid size-6 place-items-center rounded-full bg-primary text-primary-foreground">
              <Check className="size-3.5" />
            </span>
            A story, kept together
          </div>
        </div>
      </section>

      <section className="border-y border-border/70 bg-card/55">
        <div className="mx-auto grid max-w-7xl gap-8 px-6 py-14 sm:grid-cols-3 lg:px-10 lg:py-16">
          {keepsakes.map(({ icon: Icon, title, copy }, index) => (
            <article key={title} className="flex gap-4">
              <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-secondary text-primary">
                <Icon className="size-5" />
              </span>
              <div>
                <p className="mb-2 text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                  0{index + 1}
                </p>
                <h2 className="heritage-display text-2xl text-foreground">{title}</h2>
                <p className="mt-2 max-w-sm leading-6 text-muted-foreground">{copy}</p>
              </div>
            </article>
          ))}
        </div>
      </section>

      <footer className="mx-auto flex max-w-7xl flex-col gap-4 px-6 py-8 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between lg:px-10">
        <span>Made for the stories that make us.</span>
        <LegalLinks />
        <Link to="/auth" className="font-medium text-primary underline-offset-4 hover:underline">
          Create a private family space
        </Link>
      </footer>
    </main>
  );
}
