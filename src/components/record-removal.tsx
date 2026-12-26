import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogTrigger,
  AlertDialogContent,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogCancel,
  AlertDialogAction,
} from "@/components/ui/alert-dialog";
import { supabase } from "@/integrations/supabase/client";
import type { FamilyLink } from "@/lib/heritage-data";

export function RecordRemoval({
  table,
  id,
  familyId,
  name,
  onRemoved,
}: {
  table: "persons" | "family_stories" | FamilyLink["table"];
  id: string;
  familyId: string;
  name: string;
  onRemoved: () => void;
}) {
  const [open, setOpen] = useState(false);
  const person = table === "persons";
  const union = table === "unions";
  const story = table === "family_stories";
  const label = story
    ? "Delete story"
    : person
      ? "Delete person"
      : union
        ? "Remove partnership"
        : "Remove link";
  const mutation = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase
        .from(table)
        .delete()
        .eq("id", id)
        .eq("family_id", familyId)
        .select("id");
      if (error || !data?.length)
        throw new Error("Nothing was removed. Please reload and try again.");
    },
    onSuccess: () => {
      setOpen(false);
      onRemoved();
    },
  });
  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        if (!mutation.isPending) {
          mutation.reset();
          setOpen(next);
        }
      }}
    >
      <AlertDialogTrigger asChild>
        <Button
          variant="outline"
          className="h-11 rounded-xl text-destructive"
          aria-label={`${label}: ${name}`}
        >
          {label}
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent className="max-h-[90vh] wrap-anywhere w-[calc(100%-2rem)] overflow-y-auto rounded-2xl p-5">
        <AlertDialogHeader>
          <AlertDialogTitle>
            {story
              ? "Permanently delete this story?"
              : person
                ? `Permanently delete ${name}?`
                : union
                  ? "Remove this partnership?"
                  : "Remove this family link?"}
          </AlertDialogTitle>
          <AlertDialogDescription className="wrap-anywhere">
            {story
              ? `Permanently delete ${name}? The story and your family's edits will be removed. Your people, memories and other records stay. This cannot be undone.`
              : person
                ? "This permanently deletes this person's details and all their family connections. Memories stay in the family but are no longer tagged to this person. This cannot be undone. Their sign-in account is not deleted."
                : union
                  ? `Remove ${name}? This removes the whole partnership, not any person. Parent and child links stay, but are no longer attached to this partnership. Everyone's details and memories stay in the family.`
                  : `Remove ${name}? Neither person will be deleted. Their details and memories stay in the family.`}
          </AlertDialogDescription>
        </AlertDialogHeader>
        {mutation.isError && (
          <p role="alert" className="text-sm text-destructive">
            Nothing was removed. Please reload and try again.
          </p>
        )}
        <AlertDialogFooter className="gap-2">
          <AlertDialogCancel disabled={mutation.isPending} className="mt-0 h-11">
            Cancel
          </AlertDialogCancel>
          <AlertDialogAction
            disabled={mutation.isPending}
            onClick={(event) => {
              event.preventDefault();
              mutation.mutate();
            }}
            className="h-11 bg-destructive text-destructive-foreground hover:bg-destructive/90"
          >
            {mutation.isPending
              ? "Removing…"
              : story
                ? "Permanently delete story"
                : person
                  ? "Permanently delete person"
                  : union
                    ? "Confirm remove partnership"
                    : "Confirm remove link"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
