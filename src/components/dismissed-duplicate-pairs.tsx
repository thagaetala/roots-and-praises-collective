import { getPersonDisplayName } from "@/lib/heritage-data";
import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useFamilyUpdates, type FamilyWorkspace } from "@/hooks/use-family-workspace";
import { supabase } from "@/integrations/supabase/client";
import { describeLifeDates } from "@/lib/heritage-data";

export function DismissedDuplicatePairs({ data }: { data: FamilyWorkspace }) {
  const { update } = useFamilyUpdates(data.family.id);
  const undo = useMutation({
    mutationFn: async (id: string) => {
      if (data.role !== "owner") throw new Error("Only Owners can undo a decision.");
      const { data: rows, error } = await supabase
        .from("person_duplicate_dismissals")
        .delete()
        .eq("family_id", data.family.id)
        .eq("id", id)
        .select("id");
      if (error) throw error;
      if (!rows?.length)
        throw new Error("The decision could not be removed. Refresh and try again.");
      return id;
    },
    onSuccess: (id) => {
      update("duplicateDismissals", (current) => current.filter((pair) => pair.id !== id));
      toast.success("Decision undone. This pair can be suggested again.");
    },
    onError: () => toast.error("Could not undo this decision. Please refresh and try again."),
  });
  const pairs = data.duplicateDismissals ?? [];
  if (data.role !== "owner" || !pairs.length) return null;
  const label = (id: string) => {
    const person = data.people.find((person) => person.id === id);
    return person
      ? [getPersonDisplayName(person), describeLifeDates(person)].filter(Boolean).join(" · ")
      : "Removed relative";
  };
  return (
    <details className="mb-5 min-w-0 rounded-xl border border-border p-3 text-sm">
      <summary className="min-h-10 cursor-pointer font-semibold">
        Show dismissed pairs ({pairs.length})
      </summary>
      <ul className="space-y-3">
        {pairs.map((pair) => (
          <li key={pair.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
            <span className="wrap-anywhere">
              {label(pair.person_a_id)} / {label(pair.person_b_id)}
            </span>
            <Button
              variant="outline"
              className="min-h-12"
              disabled={undo.isPending}
              onClick={() => undo.mutate(pair.id)}
            >
              Undo
            </Button>
          </li>
        ))}
      </ul>
    </details>
  );
}
