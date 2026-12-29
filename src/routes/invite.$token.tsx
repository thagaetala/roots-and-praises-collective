import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { ArrowLeft, ArrowRight, LoaderCircle, LockKeyhole } from "lucide-react";
import { useEffect, useState } from "react";
import { BrandMark } from "@/components/brand-mark";
import { SetlogoEmblem } from "@/components/setlogo-emblem";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { acceptFamilyInvite } from "@/lib/family-invites.functions";
import { toast } from "sonner";

export const Route = createFileRoute("/invite/$token")({
  head: () => ({
    meta: [
      { title: "A family invitation · Setlogo" },
      {
        name: "description",
        content: "A relative has invited you to join their private Setlogo family space.",
      },
      { property: "og:title", content: "A family invitation · Setlogo" },
      {
        property: "og:description",
        content: "Join your relatives in keeping family stories close.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: InvitePage,
});

function InvitePage() {
  const { token } = Route.useParams();
  const navigate = useNavigate({ from: "/invite/$token" });
  const joinFamily = useServerFn(acceptFamilyInvite);
  const [signedIn, setSignedIn] = useState(false);
  const [checking, setChecking] = useState(true);
  const [joining, setJoining] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    void supabase.auth.getUser().then(({ data }) => {
      if (!active) return;
      setSignedIn(Boolean(data.user));
      setChecking(false);
    });
    return () => {
      active = false;
    };
  }, []);

  const acceptInvite = async () => {
    setJoining(true);
    setError("");
    const { familyId, problem } = await joinFamily({ data: { token } }).catch(
      () => ({ familyId: null, problem: "unreachable" }) as const,
    );
    if (!familyId) {
      setError(
        problem === "different_email"
          ? "This invitation was made for a different email address. Please sign in with the invited email."
          : problem === "unreachable"
            ? "We couldn't reach Setlogo just now. Please check your connection and try again."
            : "This invitation may have expired or already been used. Ask your relative for a fresh invitation.",
      );
      setJoining(false);
      return;
    }
    toast.success("You’re now part of your family space.");
    await navigate({ to: "/app", search: { family: familyId } });
  };

  return (
    <main className="grid min-h-screen place-items-center bg-background px-5 py-10">
      <section className="w-full max-w-lg rounded-[2rem] border border-border bg-card p-7 shadow-lg sm:p-10">
        <Link to="/" className="inline-flex items-center gap-3">
          <BrandMark className="size-10" />
          <span className="text-xs font-semibold tracking-[0.13em]">SETLOGO</span>
        </Link>
        <SetlogoEmblem priority className="mx-auto mt-8 size-24 sm:size-28" />
        <p className="mt-6 text-xs font-semibold uppercase tracking-[0.16em] text-primary">
          A place among your people
        </p>
        <h1 className="heritage-display mt-3 text-4xl sm:text-5xl">
          Your family is saving a place for you.
        </h1>
        <p className="mt-4 leading-7 text-muted-foreground">
          Join your relative in gathering names, stories and memories in one private family space.
        </p>
        <div className="mt-7 flex items-start gap-3 rounded-xl bg-secondary/60 p-4 text-sm leading-6 text-secondary-foreground">
          <LockKeyhole className="mt-0.5 size-4 shrink-0" /> This link is private to your family.
          Sign in with the invited email, if one was specified.
        </div>
        {error && (
          <p role="alert" className="mt-5 text-sm text-destructive">
            {error}
          </p>
        )}
        <div className="mt-7">
          {checking ? (
            <Button disabled className="h-12 w-full rounded-xl">
              <LoaderCircle className="animate-spin" /> Checking your invitation…
            </Button>
          ) : signedIn ? (
            <Button
              disabled={joining}
              onClick={() => void acceptInvite()}
              className="h-12 w-full rounded-xl"
            >
              {joining ? "Joining your family…" : "Accept invitation"}
              <ArrowRight />
            </Button>
          ) : (
            <Button asChild className="h-12 w-full rounded-xl">
              <Link to="/auth" search={{ invite: token }}>
                Sign in to join your family <ArrowRight />
              </Link>
            </Button>
          )}
        </div>
        <Link
          to="/"
          className="mt-6 inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-4" /> Back to Setlogo
        </Link>
      </section>
    </main>
  );
}
