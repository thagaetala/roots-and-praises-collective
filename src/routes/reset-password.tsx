import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { ArrowRight, CheckCircle2 } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { BrandMark } from "@/components/brand-mark";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/reset-password")({
  head: () => ({
    meta: [
      { title: "Choose a new password · Heritage Roots" },
      {
        name: "description",
        content: "Securely choose a new password for your Heritage Roots account.",
      },
      { property: "og:title", content: "Choose a new password · Heritage Roots" },
      { property: "og:description", content: "Return to your private family space." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ResetPasswordPage,
});

function ResetPasswordPage() {
  const navigate = useNavigate({ from: "/reset-password" });
  const [ready, setReady] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");
  const [password, setPassword] = useState("");

  useEffect(() => {
    let active = true;
    const hash = new URLSearchParams(window.location.hash.slice(1));
    const hasRecoveryHash = hash.get("type") === "recovery" && Boolean(hash.get("access_token"));
    void supabase.auth.getSession().then(({ data }) => {
      if (active) setReady(hasRecoveryHash && Boolean(data.session));
    });
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (active && event === "PASSWORD_RECOVERY" && session) setReady(true);
    });
    return () => {
      active = false;
      data.subscription.unsubscribe();
    };
  }, []);

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    const { error: updateError } = await supabase.auth.updateUser({ password });
    if (updateError) {
      setError("That link may have expired. Request a fresh reset link and try again.");
      return;
    }
    setSaved(true);
  };

  return (
    <main className="grid min-h-screen place-items-center bg-background px-5 py-10">
      <section className="w-full max-w-md rounded-3xl border border-border bg-card p-7 shadow-lg sm:p-9">
        <Link to="/" className="mb-9 inline-flex items-center gap-3">
          <BrandMark className="size-10" />
          <span className="text-xs font-semibold tracking-[0.13em]">HERITAGE ROOTS</span>
        </Link>
        {saved ? (
          <>
            <span className="grid size-12 place-items-center rounded-2xl bg-secondary text-primary">
              <CheckCircle2 className="size-6" />
            </span>
            <h1 className="heritage-display mt-6 text-4xl">You're back in.</h1>
            <p className="mt-3 leading-6 text-muted-foreground">
              Your password has been updated. Sign in with your new password to return to your
              family.
            </p>
            <Button
              className="mt-7 h-12 w-full rounded-xl"
              onClick={() => void navigate({ to: "/auth", search: {} })}
            >
              Return to sign in <ArrowRight />
            </Button>
          </>
        ) : !ready ? (
          <>
            <h1 className="heritage-display text-4xl">This link needs a fresh start.</h1>
            <p className="mt-3 leading-6 text-muted-foreground">
              Open the password-reset link from your latest email, or request a new one.
            </p>
            <Button asChild variant="outline" className="mt-7 h-12 w-full rounded-xl">
              <Link to="/auth" search={{}}>
                Back to sign in
              </Link>
            </Button>
          </>
        ) : (
          <>
            <h1 className="heritage-display text-4xl">Choose a new password.</h1>
            <p className="mt-3 leading-6 text-muted-foreground">
              Choose a new password for your Heritage Roots account.
            </p>
            <form onSubmit={(event) => void onSubmit(event)} className="mt-8 space-y-5">
              <div className="space-y-2">
                <Label htmlFor="new-password">New password</Label>
                <Input
                  autoComplete="new-password"
                  id="new-password"
                  minLength={8}
                  required
                  type="password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  className="h-12 rounded-xl"
                />
              </div>
              {error && (
                <p role="alert" className="text-sm text-destructive">
                  {error}
                </p>
              )}
              <Button className="h-12 w-full rounded-xl">
                Update password <ArrowRight />
              </Button>
            </form>
          </>
        )}
      </section>
    </main>
  );
}
