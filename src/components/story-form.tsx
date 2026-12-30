import { useMutation } from "@tanstack/react-query";
import { Copy, Sparkles } from "lucide-react";
import { useState, type FormEvent } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { FormError } from "@/components/form-fields";
import { generateFamilyStory } from "@/lib/family-stories.functions";
import { Textarea } from "@/components/ui/textarea";
import { SubmitButton } from "@/components/form-fields";
import type { FamilyWorkspace } from "@/hooks/use-family-workspace";
import { supabase } from "@/integrations/supabase/client";

export type FamilyStory = FamilyWorkspace["stories"][number];

export function EditStoryForm({ story, onSaved }: { story: FamilyStory; onSaved: () => void }) {
  const [title, setTitle] = useState(story.title);
  const [content, setContent] = useState(story.story_content);
  const [error, setError] = useState("");
  const mutation = useMutation({
    mutationFn: async () => {
      const { error: saveError } = await supabase
        .from("family_stories")
        .update({
          title: title.trim(),
          story_content: content.trim(),
          story_origin_code:
            story.story_origin_code === "human_written" ? "human_written" : "ai_edited",
        })
        .eq("family_id", story.family_id)
        .eq("id", story.id)
        .select("id")
        .single();
      if (saveError) throw saveError;
    },
    onSuccess: onSaved,
    onError: () =>
      setError("We couldn't save your changes. Your words are still here; please try again."),
  });
  return (
    <form
      className="space-y-5"
      onSubmit={(event) => {
        event.preventDefault();
        setError("");
        if (!title.trim() || !content.trim()) {
          setError("Please add a title and some story words.");
          return;
        }
        mutation.mutate();
      }}
    >
      <div className="space-y-2">
        <Label htmlFor="edit-story-title">Story title</Label>
        <Input
          id="edit-story-title"
          value={title}
          maxLength={200}
          required
          disabled={mutation.isPending}
          onChange={(event) => setTitle(event.target.value)}
          className="h-12 rounded-xl"
        />
      </div>
      <div className="space-y-2">
        <Label htmlFor="edit-story-content">Story words</Label>
        <Textarea
          id="edit-story-content"
          value={content}
          required
          disabled={mutation.isPending}
          onChange={(event) => setContent(event.target.value)}
          className="min-h-72 rounded-xl leading-7"
        />
        <p className="text-sm text-muted-foreground">
          Refine this draft with your family. Saving these changes does not send anything to AI.
        </p>
      </div>
      <FormError message={error} />
      <SubmitButton busy={mutation.isPending}>Save story changes</SubmitButton>
    </form>
  );
}

export function StoryForm({ familyId, onSaved }: { familyId: string; onSaved: () => void }) {
  const [title, setTitle] = useState("Our family story");
  const [confirmed, setConfirmed] = useState(false);
  const [error, setError] = useState("");
  const [unfiledStory, setUnfiledStory] = useState<string | null>(null);
  const generate = useServerFn(generateFamilyStory);
  const mutation = useMutation({
    mutationFn: async () => {
      const generated = await generate({
        data: { familyId, title: title.trim(), shareConfirmed: true },
      });
      if (!generated.story) throw new Error("No story text came back. Please try again later.");
      return generated;
    },
    onSuccess: (result) => {
      if (result.saved) {
        onSaved();
      } else {
        setUnfiledStory(result.story);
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
      <div className="space-y-3 rounded-2xl border border-primary/15 bg-secondary/60 p-4 text-sm leading-6 text-secondary-foreground">
        <p>
          To write this draft, Setlogo will share your family surname, motto, description,
          relationships, timeline milestones, clan/praise records, and adult relatives’ names,
          dates, and places with Lovable AI. Biographies, photos, voice recordings, documents, and
          living children’s exact birth dates/places are not sent.
        </p>
        <p>The selected details include:</p>
        <ul className="list-disc space-y-1 pl-5">
          <li>your family’s surname, motto and description;</li>
          <li>relatives’ names, life dates, places, clan and praise names and cultural groups;</li>
          <li>who is whose parent, child or partner, and how sure your family is;</li>
          <li>timeline events with their dates, places and the relatives tagged in them;</li>
          <li>clan notes, languages and praise poetry.</li>
        </ul>
        <p>
          <strong className="font-semibold">Living children are protected.</strong> For anyone who
          is or may be under age, we share only a first name, an age group, their family links and
          the events they are part of, without exact dates or places. Their birth date and
          birthplace are left out.
        </p>
        <p>
          We never send phone numbers, biographies, photos, audio or documents. Your motto,
          description, clan notes, praises and event titles are shared in your own words, so please
          check they don’t say where a child lives.
        </p>
      </div>
      <div className="space-y-2">
        <Label htmlFor="story-title">Story title</Label>
        <Input
          id="story-title"
          value={title}
          maxLength={200}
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
        AI-assisted draft · Review with your family. Your choice is asked every time. The saved
        story stays private to this family’s collaborators.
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
