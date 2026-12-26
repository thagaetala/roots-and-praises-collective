import { BookHeart, LockKeyhole, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { DialogRequest } from "@/components/workspace/workspace-dialog";
import { EmptyState, PageHeading } from "@/components/workspace/shared";
import { useFamilyUpdates, type FamilyWorkspace } from "@/hooks/use-family-workspace";
import { StoryContent } from "@/components/story-content";
import { RecordRemoval } from "@/components/record-removal";
import { formatDate } from "@/lib/heritage-data";
import type { FamilyPermissions } from "@/lib/heritage-permissions";

const storyPermissionHint =
  "Selected family details are shared with Lovable AI only after you confirm for this story.";

export function StoriesSection({
  data,
  permissions,
  onOpen,
}: {
  data: FamilyWorkspace;
  permissions: FamilyPermissions;
  onOpen: (dialog: DialogRequest) => void;
}) {
  const { refresh } = useFamilyUpdates(data.family.id);
  return (
    <section>
      <PageHeading
        eyebrow="A STORY THAT SOUNDS LIKE YOUR FAMILY"
        title="Our family stories"
        description="Create a keepsake from details your family has chosen to preserve. Read each draft together and change any detail that doesn’t feel right."
        icon={<Sparkles className="size-5" />}
      >
        {permissions.canEdit && (
          <Button className="h-11 rounded-xl shadow-none" onClick={() => onOpen({ mode: "story" })}>
            <Sparkles /> Generate a family story
          </Button>
        )}
      </PageHeading>
      <div className="mb-7 grid grid-cols-1 gap-4 rounded-3xl border border-border bg-card p-5 sm:grid-cols-[auto_minmax(0,1fr)_auto] sm:items-center sm:p-6">
        <span className="grid size-12 place-items-center rounded-2xl bg-secondary text-primary">
          <LockKeyhole className="size-5" />
        </span>
        <div>
          <p className="text-sm font-semibold">Your family stays in control.</p>
          <p className="mt-1 text-sm leading-6 text-muted-foreground">
            {storyPermissionHint} The generator leaves out biographies, photos, recordings and
            documents.
          </p>
        </div>
        <span className="text-xs font-medium text-muted-foreground">
          {data.stories.length} saved {data.stories.length === 1 ? "story" : "stories"}
        </span>
      </div>
      {data.stories.length ? (
        <div className="space-y-5">
          {data.stories.map((story) => (
            <article
              key={story.id}
              className="rounded-3xl border border-border bg-card p-6 sm:p-10"
            >
              <p className="text-xs font-semibold uppercase tracking-[0.13em] text-primary">
                <span>
                  {story.story_origin_code === "ai_draft"
                    ? "AI-assisted draft · Review with your family"
                    : story.story_origin_code === "ai_edited"
                      ? "Edited by family"
                      : "Written by family"}
                </span>
                <span className="mt-2 block font-normal tracking-normal text-muted-foreground">
                  {formatDate(story.created_at.slice(0, 10))}
                </span>
              </p>
              <h2 className="heritage-display mt-3 wrap-anywhere text-3xl sm:text-4xl">
                {story.title}
              </h2>
              <div className="mt-6 max-w-3xl">
                <StoryContent content={story.story_content} />
              </div>
              {permissions.canEdit && (
                <div className="mt-6 flex flex-wrap gap-3">
                  <Button
                    variant="outline"
                    className="h-11 rounded-xl"
                    onClick={() => onOpen({ mode: "edit-story", story })}
                  >
                    Edit story
                  </Button>
                  {permissions.canDelete && (
                    <RecordRemoval
                      table="family_stories"
                      id={story.id}
                      familyId={story.family_id}
                      name={story.title}
                      onRemoved={() => refresh("stories")}
                    />
                  )}
                </div>
              )}
            </article>
          ))}
        </div>
      ) : (
        <EmptyState
          icon={<BookHeart />}
          title="Your family's story is still unfolding."
          copy="When you’re ready, gather the details you’ve chosen to keep and shape them into a story."
          action={
            permissions.canEdit ? (
              <Button onClick={() => onOpen({ mode: "story" })}>
                <Sparkles /> Begin a family story
              </Button>
            ) : undefined
          }
        />
      )}
    </section>
  );
}
