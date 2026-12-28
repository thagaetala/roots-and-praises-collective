import { z } from "zod";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { ArrowLeft, ArrowRight, Eye, EyeOff, KeyRound } from "lucide-react";
import { useState, type FormEvent } from "react";
import { BrandMark } from "@/components/brand-mark";
import { LegalLinks } from "@/components/legal-page";
import { SetlogoEmblem } from "@/components/setlogo-emblem";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable";
import { toast } from "sonner";

export const Route = createFileRoute("/auth")({
  validateSearch: z.object({ invite: z.string().uuid().optional() }),
  head: () => ({
    meta: [
      { title: "Sign in · Setlogo" },
      { name: "description", content: "Sign in or create your private family space." },
      { property: "og:title", content: "Sign in · Setlogo" },
      { property: "og:description", content: "Your family stories, kept close." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AuthPage,
});

function AuthPage() {
  const search = Route.useSearch();
  const navigate = useNavigate({ from: "/auth" });
  const queryClient = useQueryClient();
  const [mode, setMode] = useState<"sign-in" | "sign-up" | "forgot">("sign-in");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  const destination = () => {
    void navigate({ to: "/app", search: search.invite ? { invite: search.invite } : {} });
  };

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    try {
      if (mode === "forgot") {
        const { error: resetError } = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: `${window.location.origin}/reset-password`,
        });
        if (resetError) throw resetError;
        setNotice("Check your inbox for a secure link to choose a new password.");
        return;
      }

      if (mode === "sign-up") {
        const redirectTo = new URL("/auth", window.location.origin);
        if (search.invite) redirectTo.searchParams.set("invite", search.invite);
        const { data, error: signUpError } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            data: { full_name: fullName.trim() },
            emailRedirectTo: redirectTo.toString(),
          },
        });
        if (signUpError) throw signUpError;
        if (!data.session) {
          setNotice("Your account is ready. Please check your email to confirm it, then sign in.");
          setMode("sign-in");
          return;
        }
      } else {
        const { error: signInError } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (signInError) throw signInError;
      }

      await queryClient.invalidateQueries();
      destination();
    } catch (reason) {
      setError(
        reason instanceof Error ? reason.message : "We couldn't complete that. Please try again.",
      );
    } finally {
      setBusy(false);
    }
  };

  const continueWithGoogle = async () => {
    setBusy(true);
    setError("");
    try {
      const intendedPath = search.invite
        ? `/app?invite=${encodeURIComponent(search.invite)}`
        : "/app";
      window.sessionStorage.setItem("heritage-next", intendedPath);
      const result = await lovable.auth.signInWithOAuth("google", {
        redirect_uri: window.location.origin,
      });
      if (result.error) {
        setError("Google sign-in isn't available right now. Please try email instead.");
        setBusy(false);
        toast.error("We couldn't start Google sign-in.");
        return;
      }
      if (!result.redirected) {
        await queryClient.invalidateQueries();
        destination();
        setBusy(false);
      }
    } catch {
      setError("Google sign-in isn't available right now. Please try email instead.");
      setBusy(false);
      toast.error("We couldn't start Google sign-in.");
    }
  };

  return (
    <main className="min-h-screen bg-background lg:grid lg:grid-cols-[1.05fr_0.95fr]">
      <section className="relative hidden min-h-screen overflow-hidden bg-primary p-12 text-primary-foreground lg:flex lg:flex-col lg:justify-between lg:p-16">
        <div className="absolute -right-36 -top-20 size-[34rem] rounded-full border border-primary-foreground/10" />
        <div className="absolute -right-20 top-10 size-[22rem] rounded-full border border-primary-foreground/10" />
        <Link to="/" className="relative flex w-fit items-center gap-3 text-primary-foreground">
          <BrandMark className="size-10" />
          <span className="text-[15px] font-semibold tracking-[0.13em]">SETLOGO</span>
        </Link>
        <div className="relative max-w-xl">
          <SetlogoEmblem priority className="mb-8 h-auto w-full max-w-[220px] xl:max-w-[260px]" />
          <p className="mb-5 text-xs font-semibold uppercase tracking-[0.18em] text-primary-foreground/70">
            The names we carry. The stories we share.
          </p>
          <h1 className="heritage-display text-6xl leading-[1.04] text-primary-foreground">
            Some things are too precious to be forgotten.
          </h1>
          <p className="mt-6 max-w-md text-lg leading-8 text-primary-foreground/75">
            Make a little room for your family's people, praises and memories — and invite the ones
            who belong.
          </p>
        </div>
        <div className="relative flex items-center gap-3 text-sm text-primary-foreground/70">
          <span className="size-2 rounded-full bg-accent" /> Yours to share, with the people you
          choose.
        </div>
      </section>

      <section className="flex min-h-screen flex-col px-5 py-5 sm:px-10 lg:px-14">
        <div className="flex items-center justify-between lg:justify-end">
          <Link
            to="/"
            className="flex items-center gap-2 text-sm font-semibold tracking-[0.12em] lg:hidden"
          >
            <BrandMark className="size-9" /> SETLOGO
          </Link>
          <Link
            to="/"
            className="hidden items-center gap-2 text-sm text-muted-foreground transition hover:text-foreground lg:inline-flex"
          >
            <ArrowLeft className="size-4" /> Back to home
          </Link>
        </div>
        <div className="mx-auto flex w-full max-w-[440px] grow flex-col justify-center py-10">
          <SetlogoEmblem priority className="mx-auto mb-6 h-auto w-32 lg:hidden" />
          <p className="text-sm font-semibold text-primary">YOUR FAMILY, TOGETHER</p>
          <h2 className="heritage-display mt-3 text-4xl text-foreground sm:text-5xl">
            {mode === "sign-up"
              ? "Begin with your name."
              : mode === "forgot"
                ? "Let's get you back."
                : "Welcome back."}
          </h2>
          <p className="mt-3 leading-6 text-muted-foreground">
            {mode === "sign-up"
              ? "Create your account, then bring your family stories home."
              : mode === "forgot"
                ? "We'll send a private link to reset your password."
                : "Your family's stories are waiting right where you left them."}
          </p>

          {mode !== "forgot" && (
            <Button
              type="button"
              variant="outline"
              className="google-provider-button mt-8 h-12 w-full gap-[10px] rounded-xl border-google-border bg-google-background px-3 text-sm font-medium text-google-foreground hover:bg-google-background hover:text-google-foreground"
              disabled={busy}
              onClick={() => void continueWithGoogle()}
            >
              <GoogleGlyph /> Continue with Google
            </Button>
          )}

          {mode !== "forgot" && (
            <div className="my-6 flex items-center gap-3 text-xs text-muted-foreground">
              <span className="h-px flex-1 bg-border" /> OR WITH EMAIL{" "}
              <span className="h-px flex-1 bg-border" />
            </div>
          )}

          <form onSubmit={(event) => void onSubmit(event)} className="space-y-5">
            {mode === "sign-up" && (
              <div className="space-y-2">
                <Label htmlFor="full-name">Your name</Label>
                <Input
                  id="full-name"
                  autoComplete="name"
                  value={fullName}
                  onChange={(event) => setFullName(event.target.value)}
                  placeholder="The name your family calls you"
                  required
                  className="h-12 rounded-xl bg-card"
                />
              </div>
            )}
            <div className="space-y-2">
              <Label htmlFor="email">Email address</Label>
              <Input
                id="email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="you@example.com"
                required
                className="h-12 rounded-xl bg-card"
              />
            </div>
            {mode !== "forgot" && (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label htmlFor="password">Password</Label>
                  {mode === "sign-in" && (
                    <button
                      type="button"
                      className="text-xs font-medium text-primary underline-offset-4 hover:underline"
                      onClick={() => {
                        setError("");
                        setNotice("");
                        setMode("forgot");
                      }}
                    >
                      Forgot password?
                    </button>
                  )}
                </div>
                <div className="relative">
                  <Input
                    id="password"
                    type={showPassword ? "text" : "password"}
                    autoComplete={mode === "sign-up" ? "new-password" : "current-password"}
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    minLength={8}
                    required
                    className="h-12 rounded-xl bg-card pr-12"
                  />
                  <button
                    type="button"
                    className="absolute inset-y-0 right-0 grid w-12 place-items-center text-muted-foreground"
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    onClick={() => setShowPassword(!showPassword)}
                  >
                    {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                  </button>
                </div>
                {mode === "sign-up" && (
                  <p className="text-xs text-muted-foreground">Use at least 8 characters.</p>
                )}
              </div>
            )}
            {error && (
              <p
                role="alert"
                className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2.5 text-sm text-destructive"
              >
                {error}
              </p>
            )}
            {notice && (
              <p
                role="status"
                className="rounded-lg border border-primary/20 bg-secondary px-3 py-2.5 text-sm text-secondary-foreground"
              >
                {notice}
              </p>
            )}
            <Button
              type="submit"
              size="lg"
              disabled={busy}
              className="h-12 w-full rounded-xl text-sm shadow-none"
            >
              {busy
                ? "One moment…"
                : mode === "sign-up"
                  ? "Create my account"
                  : mode === "forgot"
                    ? "Send reset link"
                    : "Sign in to your family space"}
              {!busy && (mode === "forgot" ? <KeyRound /> : <ArrowRight />)}
            </Button>
          </form>

          {mode === "sign-up" && (
            <p className="mt-4 text-center text-sm leading-6 text-muted-foreground">
              By creating an account, you agree to Setlogo’s{" "}
              <Link to="/terms" className="text-primary underline underline-offset-4">
                Terms of Service
              </Link>{" "}
              and{" "}
              <Link to="/privacy" className="text-primary underline underline-offset-4">
                Privacy Policy
              </Link>
              . Your family records stay private to the relatives you invite.
            </p>
          )}
          <div className="mt-4 flex justify-center">
            <LegalLinks />
          </div>

          <p className="mt-7 text-center text-sm text-muted-foreground">
            {mode === "forgot" ? (
              <button
                type="button"
                className="font-medium text-primary underline-offset-4 hover:underline"
                onClick={() => {
                  setError("");
                  setNotice("");
                  setMode("sign-in");
                }}
              >
                Back to sign in
              </button>
            ) : mode === "sign-up" ? (
              "Already have an account? "
            ) : (
              "New to Setlogo? "
            )}
            {mode !== "forgot" && (
              <button
                type="button"
                className="font-semibold text-primary underline-offset-4 hover:underline"
                onClick={() => {
                  setError("");
                  setNotice("");
                  setMode(mode === "sign-up" ? "sign-in" : "sign-up");
                }}
              >
                {mode === "sign-up" ? "Sign in" : "Create an account"}
              </button>
            )}
          </p>
        </div>
        <p className="mx-auto max-w-[440px] pb-2 text-center text-xs leading-5 text-muted-foreground">
          Your family records are private and visible only to the relatives you welcome.
        </p>
      </section>
    </main>
  );
}

function GoogleGlyph() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      aria-hidden="true"
      className="size-[18px]"
    >
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
      />
    </svg>
  );
}
