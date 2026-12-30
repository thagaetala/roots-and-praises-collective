import { useMutation } from "@tanstack/react-query";
import { CircleCheck, CircleHelp, CircleX, Minus, PencilLine, Plus, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { YouBadge } from "@/components/my-place";
import { Button } from "@/components/ui/button";
import { useFamilyUpdates, type FamilyWorkspace } from "@/hooks/use-family-workspace";
import { supabase } from "@/integrations/supabase/client";
import {
  currentRsvps,
  gatheringRights,
  headcount,
  MOST_GUESTS,
  type Gathering,
  type Rsvp,
  type RsvpStatus,
} from "@/lib/gatherings";
import { cn } from "@/lib/utils";

const answers = [
  { status: "attending", label: "Attending", icon: CircleCheck },
  { status: "maybe", label: "Maybe", icon: CircleHelp },
  { status: "declined", label: "Can't make it", icon: CircleX },
] as const;
const peopleCount = (count: number) => `${count} ${count === 1 ? "person" : "people"}`;

const choiceClass =
  "flex min-w-0 cursor-pointer items-center justify-center gap-2 rounded-2xl border-2 border-border bg-background px-3 text-center font-semibold outline-hidden transition hover:bg-secondary focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-wait aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-primary-foreground";

export function GatheringRsvps({
  data,
  gathering,
  userId,
  displayName,
  canEdit,
  open,
  onRecord,
}: {
  data: FamilyWorkspace;
  gathering: Gathering;
  userId: string;
  displayName: string;
  canEdit: boolean;
  /** Relatives answer only while the gathering is still to come. */
  open: boolean;
  onRecord: (rsvp?: Rsvp) => void;
}) {
  const { refresh, update } = useFamilyUpdates(data.family.id);
  const rights = gatheringRights(gathering, userId, canEdit);
  const saved = data.rsvps.filter((rsvp) => rsvp.gathering_id === gathering.id);
  const shown = currentRsvps(saved);
  const own = saved.find((rsvp) => rsvp.user_id === userId);
  const count = headcount(shown);

  const answer = useMutation({
    mutationFn: async (choice: { status: RsvpStatus; guests: number }) => {
      const details = {
        rsvp_status: choice.status,
        guest_count: choice.guests,
        attendee_name: displayName,
        person_id: data.myPersonId,
      };
      const table = supabase.from("gathering_rsvps");
      const result = own
        ? await table.update(details).eq("id", own.id).select().single()
        : await table
            .insert({
              ...details,
              family_id: gathering.family_id,
              gathering_id: gathering.id,
              user_id: userId,
            })
            .select()
            .single();
      if (result.error) throw result.error;
      return result.data;
    },
    onSuccess: (row) => {
      update("rsvps", (rsvps) => [...rsvps.filter((item) => item.id !== row.id), row]);
      toast.success(
        row.rsvp_status === "attending"
          ? `Wonderful. We're expecting ${peopleCount(row.guest_count)} from you.`
          : "Your answer is saved.",
        { id: "own-rsvp" },
      );
    },
    onError: () => {
      // An answer given on another device may already be there.
      refresh("rsvps");
      toast.error("We couldn't save your answer yet. Please try again.");
    },
  });
  const status = answer.isPending ? answer.variables.status : own?.rsvp_status;
  const guests = answer.isPending ? answer.variables.guests : (own?.guest_count ?? 1);
  const bring = (people: number) => {
    if (status && people !== guests)
      answer.mutate({ status: status as RsvpStatus, guests: people });
  };

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-start">
      <section
        aria-labelledby="own-answer"
        className="min-w-0 rounded-3xl border border-border bg-card p-5 sm:p-7"
      >
        <h3 id="own-answer" className="heritage-display text-2xl">
          {open ? "Will you be there?" : "Your answer"}
        </h3>
        {open ? (
          <>
            <div
              role="group"
              aria-label="Your answer"
              className="mt-4 grid grid-cols-[minmax(0,1fr)] gap-3 min-[480px]:grid-cols-3"
            >
              {answers.map(({ status: value, label, icon: Icon }) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={status === value}
                  disabled={answer.isPending}
                  onClick={() => answer.mutate({ status: value, guests })}
                  className={cn(choiceClass, "min-h-16 text-base")}
                >
                  <Icon className="size-5 shrink-0" />
                  <span className="min-w-0">{label}</span>
                </button>
              ))}
            </div>
            {status && status !== "declined" && (
              <div className="mt-6">
                <p id="guest-count" className="text-sm font-semibold">
                  How many people, including you?
                </p>
                <div
                  role="group"
                  aria-labelledby="guest-count"
                  className="mt-3 grid grid-cols-[repeat(3,minmax(0,1fr))] gap-3"
                >
                  {[1, 2, 3].map((people) => (
                    <button
                      key={people}
                      type="button"
                      aria-pressed={people === 3 ? guests >= 3 : guests === people}
                      disabled={answer.isPending}
                      onClick={() => bring(people === 3 ? Math.max(3, guests) : people)}
                      className={cn(choiceClass, "min-h-14 text-lg")}
                    >
                      {people === 3 ? "3+" : people}
                    </button>
                  ))}
                </div>
                {guests >= 3 && (
                  <div className="mt-3 grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-2xl bg-secondary p-2">
                    <Button
                      variant="outline"
                      className="size-12 rounded-xl"
                      aria-label="One person fewer"
                      disabled={answer.isPending}
                      onClick={() => bring(guests - 1)}
                    >
                      <Minus />
                    </Button>
                    <p role="status" className="text-center font-semibold">
                      {peopleCount(guests)}
                    </p>
                    <Button
                      variant="outline"
                      className="size-12 rounded-xl"
                      aria-label="One person more"
                      disabled={answer.isPending || guests >= MOST_GUESTS}
                      onClick={() => bring(guests + 1)}
                    >
                      <Plus />
                    </Button>
                  </div>
                )}
              </div>
            )}
          </>
        ) : (
          <p className="mt-3 leading-7 text-muted-foreground">
            {own
              ? `${answers.find((item) => item.status === own.rsvp_status)?.label ?? "Answered"}${own.rsvp_status === "declined" ? "" : ` · ${peopleCount(own.guest_count)}`}`
              : "You didn't answer."}{" "}
            Answers are closed for this gathering.
          </p>
        )}
      </section>

      <section
        aria-labelledby="who-is-coming"
        className="min-w-0 rounded-3xl border border-border bg-card p-5 sm:p-7"
      >
        <h3 id="who-is-coming" className="heritage-display text-2xl">
          {count.attending} {count.attending === 1 ? "relative" : "relatives"} attending
        </h3>
        <p className="mt-1 text-sm text-muted-foreground">
          {count.maybe} maybe · {count.declined} can't make it
        </p>
        {rights.canOrganise && gathering.status !== "cancelled" && (
          <Button
            variant="outline"
            className="mt-4 h-auto min-h-12 w-full whitespace-normal rounded-xl"
            onClick={() => onRecord()}
          >
            <UserPlus /> Record an answer for a relative
          </Button>
        )}
        {shown.length === 0 && (
          <p className="mt-5 text-sm leading-6 text-muted-foreground">Nobody has answered yet.</p>
        )}
        {answers.map(({ status: value, label, icon: Icon }) => {
          const group = shown.filter((rsvp) => rsvp.rsvp_status === value);
          return (
            group.length > 0 && (
              <div key={value} className="mt-6">
                <h4 className="flex items-center gap-2 text-sm font-semibold text-primary">
                  <Icon className="size-4" /> {label}
                </h4>
                <ul className="mt-1 divide-y divide-border">
                  {group.map((rsvp) => (
                    <li
                      key={rsvp.id}
                      className="grid min-h-14 grid-cols-[minmax(0,1fr)_auto] items-center gap-3 py-2"
                    >
                      <div className="min-w-0 wrap-anywhere">
                        <p className="flex flex-wrap items-center gap-x-2 font-medium">
                          {rsvp.attendee_name}
                          {rsvp.user_id === userId && <YouBadge />}
                        </p>
                        <p className="text-sm text-muted-foreground">
                          {[value !== "declined" && peopleCount(rsvp.guest_count), rsvp.notes]
                            .filter(Boolean)
                            .join(" · ")}
                        </p>
                      </div>
                      {rsvp.user_id !== userId && rights.canChangeRsvp(rsvp) && (
                        <Button
                          variant="ghost"
                          className="size-12 rounded-xl text-muted-foreground"
                          aria-label={`Change the answer for ${rsvp.attendee_name}`}
                          onClick={() => onRecord(rsvp)}
                        >
                          <PencilLine />
                        </Button>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            )
          );
        })}
      </section>
    </div>
  );
}
