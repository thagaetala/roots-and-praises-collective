import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { LoaderCircle, UserRoundCheck } from "lucide-react";
import { toast } from "sonner";
import { FormError } from "@/components/form-fields";
import { PersonSearchPicker } from "@/components/person-search-picker";
import { Button } from "@/components/ui/button";
import type { FamilyWorkspace } from "@/hooks/use-family-workspace";
import { supabase } from "@/integrations/supabase/client";
import { getPersonDisplayName, type Person } from "@/lib/heritage-data";
import { unclaimedPeople } from "@/lib/person-search";
import { cn } from "@/lib/utils";

type Member = FamilyWorkspace["roles"][number];

const claimedMessage = "This person is already linked to another collaborator's account.";
const isClaimed = (error: unknown) =>
  typeof error === "object" && error !== null && "code" in error && error.code === "23505";

/** Links the signed-in person's own account to someone on the tree, or to nobody. */
async function setMyPerson(familyId: string, personId: string | null) {
  const { error } = await supabase.rpc("set_my_family_person", {
    p_family_id: familyId,
    // The generated types leave out that an empty choice unlinks the account.
    p_person_id: personId as string,
  });
  if (error) throw error;
}

/** Marks the signed-in person's own card and profile. */
export function YouBadge({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center rounded-full bg-accent px-2 py-0.5 text-xs font-semibold leading-4 text-accent-foreground",
        className,
      )}
    >
      You
    </span>
  );
}

/** Says whose account a person is, and lets someone say "This is me" or take that back. */
export function MyPlace({
  person,
  roles,
  userId,
  onChanged,
  onStale,
}: {
  person: Person;
  roles: Member[];
  userId: string;
  onChanged: (personId: string | null) => void;
  onStale: () => void;
}) {
  const name = getPersonDisplayName(person);
  const mine = roles.find((member) => member.user_id === userId);
  const holder = roles.find((member) => member.person_id === person.id);
  const link = useMutation({
    mutationFn: (personId: string | null) => setMyPerson(person.family_id, personId),
    onSuccess: (_result, personId) => {
      onChanged(personId);
      toast.success(
        personId
          ? `You are ${name} on the family tree. It will open on your card.`
          : "Your account is no longer linked to this person.",
      );
    },
    onError: (error) => {
      if (isClaimed(error)) onStale();
      toast.error(
        isClaimed(error) ? claimedMessage : "We couldn't save that yet. Please try again.",
      );
    },
  });
  if (!mine) return null;
  if (holder && holder.user_id !== userId)
    return (
      <p className="mt-4 text-sm leading-6 text-muted-foreground">
        Linked to {holder.profiles?.display_name.trim() || "another collaborator"}’s account
      </p>
    );
  // "This is me" makes no sense, and could hurt, on someone who has passed away.
  if (!holder && !person.is_living) return null;
  return (
    <Button
      variant={holder || mine.person_id ? "ghost" : "default"}
      className={cn(
        "mt-4 min-h-11 rounded-xl shadow-none",
        holder ? "px-3 text-muted-foreground" : !mine.person_id && "w-full",
      )}
      disabled={link.isPending}
      onClick={() => link.mutate(holder ? null : person.id)}
    >
      {link.isPending ? <LoaderCircle className="animate-spin" /> : !holder && <UserRoundCheck />}
      {holder ? "Unlink from my account" : "This is me"}
    </Button>
  );
}

/** Lets an Owner say who a collaborator, or they themselves, are on the tree. */
export function CollaboratorPersonForm({
  data,
  member,
  userId,
  onSaved,
  onStale,
}: {
  data: FamilyWorkspace;
  member: Member;
  userId: string;
  onSaved: (personId: string | null) => void;
  onStale: () => void;
}) {
  const [personId, setPersonId] = useState(member.person_id ?? "");
  const [error, setError] = useState("");
  const chosen = data.people.find((person) => person.id === personId);
  const save = useMutation({
    mutationFn: async () => {
      const next = personId || null;
      if (member.user_id === userId) {
        await setMyPerson(data.family.id, next);
        return next;
      }
      const result = await supabase
        .from("family_roles")
        .update({ person_id: next })
        .eq("id", member.id)
        .select("person_id");
      if (result.error) throw result.error;
      // A change the access rules refuse reports no error and changes nothing.
      if (!result.data.length) throw new Error("This collaborator's access has changed.");
      return next;
    },
    onSuccess: onSaved,
    onError: (reason) => {
      onStale();
      setError(
        isClaimed(reason) ? claimedMessage : "We couldn't save this link yet. Please try again.",
      );
    },
  });
  return (
    <form
      className="min-w-0 space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
        setError("");
        save.mutate();
      }}
    >
      <PersonSearchPicker
        label={member.user_id === userId ? "Your place on the tree" : "Their place on the tree"}
        data={data}
        choices={unclaimedPeople(data.people, data.roles, member.id)}
        chosen={chosen}
        onChange={(id) => {
          setPersonId(id);
          setError("");
        }}
      />
      <FormError message={error} />
      <Button
        type="submit"
        className="h-12 w-full rounded-xl shadow-none"
        disabled={save.isPending || personId === (member.person_id ?? "")}
      >
        {save.isPending && <LoaderCircle className="animate-spin" />}
        {!personId && member.person_id ? "Remove the link" : "Save"}
      </Button>
    </form>
  );
}
