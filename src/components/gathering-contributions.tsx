import { useMutation } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import { Banknote, Check, HandHeart, LoaderCircle, Plus } from "lucide-react";
import { toast } from "sonner";
import { YouBadge } from "@/components/my-place";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { useFamilyUpdates, type FamilyWorkspace } from "@/hooks/use-family-workspace";
import { supabase } from "@/integrations/supabase/client";
import {
  contributionTotals,
  formatRand,
  gatheringRights,
  type Contribution,
  type ContributionKind,
  type Gathering,
} from "@/lib/gatherings";
import { formatDate } from "@/lib/heritage-data";
import { cn } from "@/lib/utils";

export function GatheringContributions({
  data,
  gathering,
  userId,
  canEdit,
  onPledge,
}: {
  data: FamilyWorkspace;
  gathering: Gathering;
  userId: string;
  canEdit: boolean;
  onPledge: (kind: ContributionKind) => void;
}) {
  const rights = gatheringRights(gathering, userId, canEdit);
  const all = data.contributions.filter((item) => item.gathering_id === gathering.id);
  const money = all.filter((item) => item.contribution_kind === "financial");
  const help = all.filter((item) => item.contribution_kind !== "financial");
  const target = gathering.contribution_target_amount;
  const totals = contributionTotals(all, target);
  const open = gathering.status !== "cancelled";
  const rows = (items: Contribution[]) =>
    items.map((item) => (
      <ContributionRow
        key={item.id}
        item={item}
        data={data}
        userId={userId}
        canConfirm={rights.canConfirm(item)}
        showAmount={
          gathering.show_individual_amounts ||
          rights.canOrganise ||
          item.contributor_user_id === userId
        }
      />
    ));

  return (
    <div className="space-y-6">
      <section
        aria-label="Progress"
        className="min-w-0 rounded-3xl border border-border bg-card p-5 sm:p-7"
      >
        <p className="text-sm text-muted-foreground">Confirmed</p>
        <p className="mt-1 wrap-anywhere">
          <span className="heritage-display text-4xl">{formatRand(totals.confirmed)}</span>
          {target ? (
            <span className="text-muted-foreground"> / Target {formatRand(target)}</span>
          ) : null}
        </p>
        {target ? (
          <Progress
            value={totals.percent}
            aria-label={`${totals.percent}% of the target confirmed`}
            className="mt-4 h-3"
          />
        ) : null}
        <p className="mt-3 text-sm leading-6 text-muted-foreground">
          {totals.waitingCount} money {totals.waitingCount === 1 ? "pledge" : "pledges"} waiting
          {totals.waitingCount ? ` (${formatRand(totals.waiting)})` : ""} · {totals.helpCount}{" "}
          {totals.helpCount === 1 ? "item or task" : "items and tasks"} ({totals.helpDone} done)
        </p>
        {open && (
          <Button
            className="mt-5 h-auto min-h-14 w-full whitespace-normal rounded-xl text-base shadow-none sm:w-auto sm:px-6"
            onClick={() => onPledge("financial")}
          >
            <Plus /> Pledge contribution or task
          </Button>
        )}
      </section>

      <section aria-labelledby="how-to-pay" className="min-w-0 rounded-3xl bg-secondary p-5 sm:p-7">
        <h3 id="how-to-pay" className="heritage-display text-2xl">
          How to pay
        </h3>
        <p className="mt-3 border-l-4 border-primary pl-4 text-sm font-medium leading-6">
          Contributions are paid directly to the Host Family's bank account or cash
          collector—Setlogo tracks pledges and confirmations only.
        </p>
        <p className="mt-4 whitespace-pre-line wrap-anywhere leading-7">
          {gathering.payment_instructions || "The host family hasn't added payment details yet."}
        </p>
      </section>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-start">
        <Board
          icon={<Banknote className="size-5" />}
          title="Financial contributions"
          note={
            rights.canOrganise && !gathering.show_individual_amounts
              ? "Other relatives see “Paid ✓” in this list, not the amounts."
              : ""
          }
          empty="No money has been pledged yet."
        >
          {rows(money)}
        </Board>
        <Board
          icon={<HandHeart className="size-5" />}
          title="In-kind and tasks"
          empty="Nobody has signed up to bring or do something yet."
          action={
            open && (
              <Button
                variant="outline"
                className="h-auto min-h-12 w-full whitespace-normal rounded-xl"
                onClick={() => onPledge("task")}
              >
                <Plus /> Sign up for a task
              </Button>
            )
          }
        >
          {rows(help)}
        </Board>
      </div>
    </div>
  );
}

function Board({
  icon,
  title,
  note,
  empty,
  action,
  children,
}: {
  icon: ReactNode;
  title: string;
  note?: string;
  empty: string;
  action?: ReactNode;
  children: ReactNode[];
}) {
  return (
    <section
      aria-label={title}
      className="min-w-0 rounded-3xl border border-border bg-card p-5 sm:p-7"
    >
      <div className="flex min-w-0 items-center gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-secondary text-primary">
          {icon}
        </span>
        <h3 className="heritage-display min-w-0 text-2xl">{title}</h3>
      </div>
      {note && <p className="mt-3 text-sm leading-6 text-muted-foreground">{note}</p>}
      {children.length ? (
        <ul className="mt-3 divide-y divide-border">{children}</ul>
      ) : (
        <p className="mt-4 text-sm leading-6 text-muted-foreground">{empty}</p>
      )}
      {action && <div className="mt-4">{action}</div>}
    </section>
  );
}

function ContributionRow({
  item,
  data,
  userId,
  canConfirm,
  showAmount,
}: {
  item: Contribution;
  data: FamilyWorkspace;
  userId: string;
  canConfirm: boolean;
  showAmount: boolean;
}) {
  const { refresh, update } = useFamilyUpdates(data.family.id);
  const [withdrawing, setWithdrawing] = useState(false);
  const money = item.contribution_kind === "financial";
  const task = item.contribution_kind === "task";
  const confirmed = item.status === "confirmed";
  const mine = item.contributor_user_id === userId;
  const confirmer = data.memberProfiles.find((profile) => profile.id === item.confirmed_by);

  const failed = () => {
    refresh("contributions");
    toast.error("That couldn't be saved. The list has been refreshed; please try again.");
  };
  const change = useMutation({
    mutationFn: async (next: { status: string; payment_method?: string }) => {
      const result = await supabase
        .from("gathering_contributions")
        .update(next)
        .eq("id", item.id)
        .select()
        .single();
      if (result.error) throw result.error;
      return result.data;
    },
    onSuccess: (row) => {
      update("contributions", (rows) => rows.map((other) => (other.id === row.id ? row : other)));
      if (row.status === "confirmed")
        toast.success(
          task
            ? `${row.item_title} is done.`
            : `Confirmed as received from ${row.contributor_name}.`,
          { action: { label: "Undo", onClick: () => change.mutate({ status: item.status }) } },
        );
    },
    onError: failed,
  });
  const withdraw = useMutation({
    mutationFn: async () => {
      const result = await supabase
        .from("gathering_contributions")
        .delete()
        .eq("id", item.id)
        .select("id");
      // A removal the access rules refuse reports no error and removes nothing.
      if (result.error || !result.data.length) throw new Error("Nothing was removed.");
    },
    onSuccess: () => {
      update("contributions", (rows) => rows.filter((other) => other.id !== item.id));
      toast.success("Your pledge is withdrawn.");
    },
    onError: failed,
  });
  const busy = change.isPending || withdraw.isPending;
  const state = confirmed
    ? money
      ? "Received"
      : task
        ? "Done"
        : "Received"
    : item.status === "paid_pending_confirmation"
      ? "Paid, waiting for confirmation"
      : "Pledged";
  const headline = !money
    ? item.item_title
    : showAmount
      ? formatRand(item.amount ?? 0)
      : item.status === "pledged"
        ? "Pledged"
        : "Paid ✓";
  const actionClass = "h-auto min-h-12 whitespace-normal rounded-xl shadow-none";

  return (
    <li className="min-w-0 py-4 wrap-anywhere">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <p className="flex min-w-0 flex-wrap items-center gap-x-2 font-semibold">
          {item.contributor_name}
          {mine && <YouBadge />}
        </p>
        <p className="min-w-0 text-lg font-semibold">{headline}</p>
      </div>
      <p
        className={cn(
          "mt-1 flex items-start gap-1.5 text-sm leading-6",
          confirmed ? "font-medium text-primary" : "text-muted-foreground",
        )}
      >
        {confirmed && <Check className="mt-1 size-4 shrink-0" />}
        <span className="min-w-0">
          {[state, money && item.payment_method].filter(Boolean).join(" · ")}
          {confirmed && item.confirmed_at && (
            <span className="font-normal text-muted-foreground">
              {" · "}
              {confirmer?.display_name.trim() || "An organiser"},{" "}
              {formatDate(item.confirmed_at.slice(0, 10))}
            </span>
          )}
        </span>
      </p>
      {item.reference_note && (
        <p className="mt-1 text-sm leading-6 text-muted-foreground">{item.reference_note}</p>
      )}
      {!confirmed && (canConfirm || mine) && (
        <div className="mt-3 flex flex-wrap gap-2">
          {canConfirm && (
            <Button
              className={actionClass}
              disabled={busy}
              aria-label={`${task ? "Mark done" : "Confirm received"}: ${item.contributor_name}, ${headline}`}
              onClick={() => change.mutate({ status: "confirmed" })}
            >
              {change.isPending ? <LoaderCircle className="animate-spin" /> : <Check />}
              {task ? "Mark done" : "Confirm received"}
            </Button>
          )}
          {mine && money && item.status === "pledged" && (
            <>
              <Button
                variant="outline"
                className={actionClass}
                disabled={busy}
                onClick={() =>
                  change.mutate({ status: "paid_pending_confirmation", payment_method: "EFT" })
                }
              >
                I've paid via EFT
              </Button>
              <Button
                variant="outline"
                className={actionClass}
                disabled={busy}
                onClick={() =>
                  change.mutate({ status: "paid_pending_confirmation", payment_method: "Cash" })
                }
              >
                I've paid in cash
              </Button>
            </>
          )}
          {mine &&
            (withdrawing ? (
              <>
                <Button
                  variant="destructive"
                  className={actionClass}
                  disabled={busy}
                  onClick={() => withdraw.mutate()}
                >
                  Yes, withdraw it
                </Button>
                <Button
                  variant="ghost"
                  className={actionClass}
                  disabled={busy}
                  onClick={() => setWithdrawing(false)}
                >
                  Keep it
                </Button>
              </>
            ) : (
              <Button
                variant="ghost"
                className={cn(actionClass, "text-muted-foreground")}
                disabled={busy}
                onClick={() => setWithdrawing(true)}
              >
                Withdraw
              </Button>
            ))}
        </div>
      )}
    </li>
  );
}
