import { useMutation } from "@tanstack/react-query";
import { Copy, Sparkles } from "lucide-react";
import { useState, type FormEvent } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { FormError } from "@/components/workspace-forms";
import { generateFamilyStory } from "@/lib/family-stories.functions";
import { supabase } from "@/integrations/supabase/client";

export function StoryForm({
  familyId,
  userId,
  onSaved,
}: {
  familyId: string;
  userId: string;
  onSaved: () => void;
}) {
  const [title, setTitle] = useState("Our family story");
  const [confirmed, setConfirmed] = useState(false);
  const [error, setError] = useState("");
  const [unfiledStory, setUnfiledStory] = useState<string | null>(null);
  const generate = useServerFn(generateFamilyStory);
  const mutation = useMutation({
    mutationFn: async () => {
      const generated = await generate({ data: { familyId, shareConfirmed: true } });
      if (!generated.story.trim())
        throw new Error("No story text came back. Please try again later.");
      if (!generated.complete) return { content: generated.story, saved: false, complete: false };
      const { error: saveError } = await supabase.from("family_stories").insert({
        family_id: familyId,
        created_by: userId,
        title: title.trim() || "Our family story",
        story_content: generated.story,
      });
      if (saveError) return { content: generated.story, saved: false, complete: true };
      return { content: generated.story, saved: true, complete: true };
    },
    onSuccess: (result) => {
      if (result.saved) {
        onSaved();
      } else {
        setUnfiledStory(result.content);
        setError(
          result.complete
            ? "Your story was written but couldn't be saved. Please copy the text before closing this window."
            : "The story stopped before it was finished. Copy this draft if you'd like to keep it; no automatic retry was made.",
        );
      }
    },
    onError: (reason) =>
      setError(reason instanceof Error ? reason.message : "We couldn't write that story yet."),
  });

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    setUnfiledStory(null);
    mutation.mutate();
  };

  return (
    <form onSubmit={submit} className="space-y-5">
      <div className="rounded-2xl border border-primary/15 bg-secondary/60 p-4 text-sm leading-6 text-secondary-foreground">
        Before writing, we’ll share the family surname, motto and description; relative names and
        recorded life dates and places; clan names and notes; ethnic-group labels; and family praise
        poetry with Lovable AI. We do not send biographies, photos, audio, or documents.
      </div>
      <div className="space-y-2">
        <Label htmlFor="story-title">Story title</Label>
        <Input
          id="story-title"
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          className="h-12 rounded-xl"
        />
      </div>
      <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-border p-4 text-sm leading-6 text-foreground">
        <input
          type="checkbox"
          checked={confirmed}
          onChange={(event) => setConfirmed(event.target.checked)}
          className="mt-1 size-4 accent-primary"
        />
        <span>
          I understand and agree to share the selected family details above with Lovable AI for this
          story.
        </span>
      </label>
      <p className="text-xs leading-5 text-muted-foreground">
        Your choice is asked every time. The saved story stays private to this family’s
        collaborators.
      </p>
      {unfiledStory && (
        <div className="space-y-2">
          <Label htmlFor="unfiled-story">Your story</Label>
          <textarea
            id="unfiled-story"
            readOnly
            value={unfiledStory}
            className="min-h-48 w-full rounded-xl border border-input bg-background p-3 text-sm leading-6"
          />
          <Button
            type="button"
            variant="outline"
            className="rounded-xl"
            onClick={() => {
              void navigator.clipboard
                .writeText(unfiledStory)
                .then(() => setError("Story copied. You can paste it into your family notes."))
                .catch(() =>
                  setError(
                    "Copying is not available in this browser. You can select and copy the story above.",
                  ),
                );
            }}
          >
            <Copy /> Copy story
          </Button>
        </div>
      )}
      <FormError message={error} />
      <Button
        type="submit"
        disabled={!confirmed || mutation.isPending}
        className="h-12 w-full rounded-xl shadow-none"
      >
        <Sparkles />
        {mutation.isPending ? "Gathering your family story…" : "Generate our family story"}
      </Button>
    </form>
  );
}
