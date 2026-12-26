import type { ReactNode } from "react";
import { ArrowRight, LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import type { Choice } from "@/hooks/use-heritage-lookups";

export const controlClass =
  "min-h-11 w-full rounded-xl border border-input bg-background px-3 text-sm text-foreground outline-none transition focus-visible:ring-2 focus-visible:ring-ring";

export function Field({
  label,
  htmlFor,
  children,
  hint,
}: {
  label: string;
  htmlFor: string;
  children: ReactNode;
  hint?: string;
}) {
  return (
    <div className="space-y-2">
      <Label htmlFor={htmlFor}>{label}</Label>
      {children}
      {hint && <p className="text-xs leading-5 text-muted-foreground">{hint}</p>}
    </div>
  );
}

/** The choices of one list. A retired choice is only offered to a record that already uses it. */
export function ChoiceOptions({ choices, selected }: { choices: Choice[]; selected: string }) {
  return choices
    .filter((choice) => choice.is_active || choice.code === selected)
    .map((choice) => (
      <option key={choice.code} value={choice.code}>
        {choice.label}
      </option>
    ));
}

export function FormError({ message }: { message: string }) {
  return message ? (
    <p
      role="alert"
      className="rounded-lg border border-destructive/25 bg-destructive/5 px-3 py-2 text-sm text-destructive"
    >
      {message}
    </p>
  ) : null;
}

export function SubmitButton({ children, busy }: { children: ReactNode; busy: boolean }) {
  return (
    <Button type="submit" disabled={busy} className="h-12 w-full rounded-xl shadow-none">
      {busy ? (
        <>
          <LoaderCircle className="animate-spin" /> Saving…
        </>
      ) : (
        <>
          {children}
          <ArrowRight />
        </>
      )}
    </Button>
  );
}
