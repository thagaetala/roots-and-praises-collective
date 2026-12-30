import { describe, expect, it, vi } from "vitest";
vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));
import { archiveResources, readAllArchiveRows } from "@/lib/family-archive";
describe("structured family archive", () => {
  it("continues past short API pages, stopping only at an empty page", async () => {
    const read = vi
      .fn()
      .mockResolvedValueOnce([1, 2])
      .mockResolvedValueOnce([3])
      .mockResolvedValueOnce([]);
    expect(await readAllArchiveRows(read)).toEqual([1, 2, 3]);
    expect(read.mock.calls).toEqual([[0], [2], [3]]);
  });
  it("does not offer partial records after a failed page", async () => {
    const read = vi.fn().mockResolvedValueOnce([1]).mockRejectedValueOnce(new Error("failed"));
    await expect(readAllArchiveRows(read)).rejects.toThrow("failed");
  });
  it("includes normalised joins but never the retired relationships or invitation tokens", () => {
    expect(archiveResources.map((r) => r.table)).toEqual(
      expect.arrayContaining([
        "parent_child_links",
        "unions",
        "union_partners",
        "media_person_tags",
        "oral_history_persons",
        "timeline_event_persons",
        "family_gatherings",
        "gathering_rsvps",
        "gathering_contributions",
      ]),
    );
    expect(archiveResources.map((r) => r.table)).not.toContain("relationships");
    expect(archiveResources.find((r) => r.table === "family_invites")?.columns).not.toContain(
      "token",
    );
  });
});
