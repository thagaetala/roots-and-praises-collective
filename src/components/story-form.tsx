import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Sparkles } from "lucide-react";
import { useState, type FormEvent } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { FormError } from "@/components/workspace-forms";
import { generateFamilyStory } from "@/lib/family-stories.functions";
import { supabase } from "@/integrations/supabase/client";

export function StoryForm({ familyId, userId, onSaved }: { familyId: string; userId: string; onSaved: () => void }) {
  const [title, setTitle] = useState("Our family story");
  const [confirmed, setConfirmed] = useState(false);
  const [error, setError] = useState("");
  const queryClient = useQueryClient();
  const generate = useServerFn(generateFamilyStory);
  const mutation = useMutation({
    mutationFn: async () => {
      const storyContent = await generate({ data: { familyId, shareConfirmed: true } });
      const { error: saveError } = await supabase.from("family_stories").insert({
        family_id: familyId,
        created_by: userId,
        title: title.trim() || "Our family story",
        story_content: storyContent,
      });
      if (saveError) return { content: storyContent, saved: false };
      return { content: storyContent, saved: true };
    },
    onSuccess: (result) => {
      if (result.saved) {
        queryClient.invalidateQueries({ queryKey: ["heritage-workspace", familyId] });
        onSaved();
      } else {
        setError("Your story was written but couldn't be saved. Please copy the text before closing this window.");
        setTitle(result.content);
      }
    },
    onError: (reason) => setError(reason instanceof Error ? reason.message : "We couldn't write that story yet."),
  });

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    mutation.mutate();
  };

  return (
    <form onSubmit={submit} className="space-y-5">
      <div className="rounded-2xl border border-primary/15 bg-secondary/60 p-4 text-sm leading-6 text-secondary-foreground">
        Before writing, we’ll share the family surname and motto, relative names and recorded life dates and places, clan notes, and family praise poetry with Lovable AI. We do not send biographies, photos, audio, or documents.
      </div>
      <div className="space-y-2"><Label htmlFor="story-title">Story title</Label><Input id="story-title" value={title} onChange={(event) => setTitle(event.target.value)} className="h-12 rounded-xl" /></div>
      <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-border p-4 text-sm leading-6 text-foreground">
        <input type="checkbox" checked={confirmed} onChange={(event) => setConfirmed(event.target.checked)} className="mt-1 size-4 accent-primary" />
        <span>I understand and agree to share the selected family details above with Lovable AI for this story.</span>
      </label>
      <p className="text-xs leading-5 text-muted-foreground">Your choice is asked every time. The saved story stays private to this family’s collaborators.</p>
      <FormError message={error} />
      <Button type="submit" disabled={!confirmed || mutation.isPending} className="h-12 w-full rounded-xl shadow-none"><Sparkles />{mutation.isPending ? "Gathering your family story…" : "Generate our family story"}</Button>
    </form>
  );
}