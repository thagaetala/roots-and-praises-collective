import { describe, expect, it } from "vitest";
import {
  contributionTotals,
  currentRsvps,
  formatRand,
  gatheringRights,
  headcount,
  readRand,
  sortGatherings,
} from "@/lib/gatherings";

const plain = (text: string) => text.replace(/\u00a0/g, " ");
const gathering = (id: string, start_date: string | null, status = "upcoming") => ({
  id,
  start_date,
  end_date: null as string | null,
  status,
});

describe("which gathering comes next", () => {
  it("puts the soonest first, keeps undated ones last, and past ones newest first", () => {
    const sorted = sortGatherings(
      [
        gathering("undated", null),
        gathering("2028", "2028-12-26"),
        gathering("2024", "2024-12-26", "completed"),
        gathering("2027", "2027-12-26"),
        gathering("2025", "2025-12-26"),
        gathering("called off", "2027-01-01", "cancelled"),
      ],
      "2026-12-30",
    );
    expect(sorted.upcoming.map((item) => item.id)).toEqual(["2027", "2028", "undated"]);
    expect(sorted.past.map((item) => item.id)).toEqual(["called off", "2025", "2024"]);
  });
  it("stays upcoming until its last day is over", () => {
    const weekend = { ...gathering("weekend", "2026-12-29"), end_date: "2026-12-31" };
    expect(sortGatherings([weekend], "2026-12-31").upcoming).toHaveLength(1);
    expect(sortGatherings([weekend], "2027-01-01").upcoming).toHaveLength(0);
  });
});

describe("expected headcount", () => {
  const rsvp = (id: string, rsvp_status: string, guest_count: number, more = {}) => ({
    id,
    rsvp_status,
    guest_count,
    user_id: null as string | null,
    person_id: null as string | null,
    updated_at: "2026-12-01",
    ...more,
  });
  it("counts everyone an attending relative brings, and nobody who only might come", () => {
    expect(
      headcount([rsvp("a", "attending", 4), rsvp("b", "attending", 1), rsvp("c", "maybe", 2)]),
    ).toMatchObject({ attending: 5, maybe: 2, declined: 0 });
  });
  it("counts a relative once when an organiser recorded them before they answered", () => {
    const recorded = rsvp("recorded", "attending", 3, {
      person_id: "gogo",
      updated_at: "2026-12-9",
    });
    const own = rsvp("own", "attending", 1, { person_id: "gogo", user_id: "gogo-account" });
    expect(currentRsvps([recorded, own])).toEqual([own]);
  });
});

describe("contribution totals", () => {
  const item = (contribution_kind: string, status: string, amount: number | null) => ({
    contribution_kind,
    status,
    amount,
  });
  it("counts only confirmed money towards the target", () => {
    expect(
      contributionTotals(
        [
          item("financial", "confirmed", 500),
          item("financial", "confirmed", 0.1),
          item("financial", "confirmed", 0.2),
          item("financial", "paid_pending_confirmation", 250),
          item("financial", "pledged", 1000),
          item("task", "confirmed", null),
          item("in_kind", "pledged", null),
        ],
        2000,
      ),
    ).toEqual({
      confirmed: 500.3,
      waiting: 1250,
      waitingCount: 2,
      helpCount: 2,
      helpDone: 1,
      percent: 25,
    });
  });
  it("never shows more than a full bar", () => {
    expect(contributionTotals([item("financial", "confirmed", 900)], 500).percent).toBe(100);
  });
  it.each([
    ["500", 500],
    ["R1 500", 1500],
    ["1,500.50", 1500.5],
    ["500,50", 500.5],
    ["12,000", 12000],
    ["-5", null],
    ["five", null],
  ])("reads %s as an amount in rand", (typed, amount) => {
    expect(readRand(typed)).toBe(amount);
  });
  it("writes rand with cents only when there are any", () => {
    expect(plain(formatRand(15000))).toBe("R 15 000");
    expect(plain(formatRand(500.5))).toBe("R 500,50");
  });
});

describe("what someone may do at a gathering", () => {
  const hosted = { host_user_id: "host" };
  it("lets a Viewer who hosts confirm others, never themselves", () => {
    const rights = gatheringRights(hosted, "host", false);
    expect(rights.canOrganise).toBe(true);
    expect(rights.canConfirm({ contributor_user_id: "viewer" })).toBe(true);
    expect(rights.canConfirm({ contributor_user_id: "host" })).toBe(false);
  });
  it("lets another Viewer do none of it", () => {
    const rights = gatheringRights(hosted, "viewer", false);
    expect(rights.canOrganise).toBe(false);
    expect(rights.canConfirm({ contributor_user_id: "viewer" })).toBe(false);
    expect(rights.canChangeRsvp({ user_id: null })).toBe(false);
  });
});
