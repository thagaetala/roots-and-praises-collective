import type { Database } from "@/integrations/supabase/types";
import { formatDate } from "@/lib/heritage-data";

type Tables = Database["public"]["Tables"];
export type Gathering = Tables["family_gatherings"]["Row"];
export type Rsvp = Tables["gathering_rsvps"]["Row"];
export type Contribution = Tables["gathering_contributions"]["Row"];

export type RsvpStatus = "attending" | "maybe" | "declined";
export type ContributionKind = "financial" | "in_kind" | "task";
export type GatheringTab = "details" | "rsvps" | "contributions";

/** The most people one RSVP may count; the database refuses more. */
export const MOST_GUESTS = 50;

export const gatheringTabFor = (chosen: string | undefined): GatheringTab =>
  chosen === "rsvps" || chosen === "contributions" ? chosen : "details";

/** Today as the reader's own calendar shows it, in the form dates are saved. */
export function todayOf(now = new Date()) {
  const part = (value: number) => String(value).padStart(2, "0");
  return `${now.getFullYear()}-${part(now.getMonth() + 1)}-${part(now.getDate())}`;
}

type Dated = Pick<Gathering, "status" | "start_date" | "end_date">;

/** Still to come: neither cancelled nor over. Without a date yet, it is still to come. */
export function isUpcoming(gathering: Dated, today = todayOf()) {
  const lastDay = gathering.end_date ?? gathering.start_date;
  return gathering.status === "upcoming" && (!lastDay || lastDay >= today);
}

/** The next gathering comes first; earlier ones follow with the most recent first. */
export function sortGatherings<Item extends Dated>(gatherings: Item[], today = todayOf()) {
  const later = "9999";
  return {
    upcoming: gatherings
      .filter((item) => isUpcoming(item, today))
      .sort((a, b) => (a.start_date ?? later).localeCompare(b.start_date ?? later)),
    past: gatherings
      .filter((item) => !isUpcoming(item, today))
      .sort((a, b) => (b.start_date ?? "").localeCompare(a.start_date ?? "")),
  };
}

export function describeWhen(gathering: Pick<Gathering, "start_date" | "end_date" | "start_time">) {
  const { start_date: start, end_date: end, start_time: time } = gathering;
  if (!start) return "Date still to be decided";
  const days =
    end && end !== start ? `${formatDate(start)} – ${formatDate(end)}` : formatDate(start);
  return time ? `${days} · ${time}` : days;
}

/** What the signed-in person may do at one gathering. The database decides the same again. */
export function gatheringRights(
  gathering: Pick<Gathering, "host_user_id">,
  userId: string,
  canEdit: boolean,
) {
  const isHost = gathering.host_user_id === userId;
  return {
    canOrganise: canEdit || isHost,
    canChangeRsvp: (rsvp: Pick<Rsvp, "user_id">) => canEdit || (isHost && rsvp.user_id === null),
    // A host who is not an Editor never confirms their own contribution.
    canConfirm: (item: Pick<Contribution, "contributor_user_id">) =>
      canEdit || (isHost && item.contributor_user_id !== userId),
  };
}

/**
 * One answer for each person. Someone recorded by an organiser who later answers with their own
 * account is counted once, by their own answer.
 */
export function currentRsvps<
  Item extends Pick<Rsvp, "id" | "user_id" | "person_id" | "updated_at">,
>(rsvps: Item[]): Item[] {
  const byPerson = new Map<string, Item>();
  for (const rsvp of rsvps) {
    if (!rsvp.person_id) continue;
    const other = byPerson.get(rsvp.person_id);
    const wins =
      !other ||
      (Boolean(rsvp.user_id) === Boolean(other.user_id)
        ? rsvp.updated_at > other.updated_at
        : Boolean(rsvp.user_id));
    if (wins) byPerson.set(rsvp.person_id, rsvp);
  }
  return rsvps.filter((rsvp) => !rsvp.person_id || byPerson.get(rsvp.person_id) === rsvp);
}

/** How many people to expect. Only those who said yes are counted as attending. */
export function headcount(rsvps: Pick<Rsvp, "rsvp_status" | "guest_count">[]) {
  const people = (status: RsvpStatus) =>
    rsvps
      .filter((rsvp) => rsvp.rsvp_status === status)
      .reduce((total, rsvp) => total + rsvp.guest_count, 0);
  return {
    attending: people("attending"),
    maybe: people("maybe"),
    declined: rsvps.filter((rsvp) => rsvp.rsvp_status === "declined").length,
  };
}

const toCents = (amount: number | null) => Math.round((amount ?? 0) * 100);

/** Where the family stands: only confirmed money counts towards the target. */
export function contributionTotals(
  contributions: Pick<Contribution, "contribution_kind" | "amount" | "status">[],
  target: number | null,
) {
  const money = contributions.filter((item) => item.contribution_kind === "financial");
  const help = contributions.filter((item) => item.contribution_kind !== "financial");
  const sum = (items: typeof money) =>
    items.reduce((total, item) => total + toCents(item.amount), 0) / 100;
  const waiting = money.filter((item) => item.status !== "confirmed");
  const confirmed = sum(money.filter((item) => item.status === "confirmed"));
  return {
    confirmed,
    waiting: sum(waiting),
    waitingCount: waiting.length,
    helpCount: help.length,
    helpDone: help.filter((item) => item.status === "confirmed").length,
    percent: target ? Math.min(100, Math.floor((confirmed / target) * 100)) : 0,
  };
}

/** An amount as South Africans write it: R 1 500, with cents only when there are any. */
export function formatRand(amount: number) {
  const [rand = "0", cents = "00"] = amount.toFixed(2).split(".");
  const grouped = rand.replace(/\B(?=(\d{3})+(?!\d))/g, "\u00a0");
  return `R\u00a0${grouped}${cents === "00" ? "" : `,${cents}`}`;
}

/** Reads an amount as people type it: "R1 500", "1,500.50" or "500,50". Null when it is no amount. */
export function readRand(text: string) {
  const plain = text
    .replace(/[\sRr]/g, "")
    .replace(/,(?=\d{3}(\D|$))/g, "")
    .replace(",", ".");
  if (!/^\d{1,9}(\.\d{1,2})?$/.test(plain)) return null;
  return Number(plain);
}
