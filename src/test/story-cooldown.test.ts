// @vitest-environment node
import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it, vi } from "vitest";
import type { Database } from "@/integrations/supabase/types";
import { checkStoryCooldown } from "@/lib/story-cooldown.server";
function fixture(data: unknown, error: unknown = null) {
  const chain = { select: vi.fn(), eq: vi.fn(), in: vi.fn(), gt: vi.fn(), limit: vi.fn() };
  for (const fn of [chain.select, chain.eq, chain.in, chain.gt]) fn.mockReturnValue(chain);
  chain.limit.mockResolvedValue({ data, error });
  return { chain, client: { from: vi.fn(() => chain) } as unknown as SupabaseClient<Database> };
}
describe("best-effort family story cooldown", () => {
  it("blocks a recently saved AI story and checks only this family's last 30 seconds", async () => {
    const { client, chain } = fixture([{ id: "recent" }]);
    const now = Date.parse("2026-12-26T09:00:00Z");
    await expect(checkStoryCooldown(client, "family-a", now)).rejects.toThrow("wait 30 seconds");
    expect(chain.eq).toHaveBeenCalledWith("family_id", "family-a");
    expect(chain.gt).toHaveBeenCalledWith("created_at", "2026-12-26T08:59:30.000Z");
    expect(chain.in).toHaveBeenCalledWith("story_origin_code", ["ai_draft", "ai_edited"]);
    expect(chain.limit).toHaveBeenCalledWith(1);
  });
  it("allows generation when no recent AI story is saved", async () => {
    const { client } = fixture([]);
    await expect(checkStoryCooldown(client, "family-a")).resolves.toBeUndefined();
  });
  it("does not proceed to generation when the check fails", async () => {
    const { client } = fixture(null, { message: "offline" });
    await expect(checkStoryCooldown(client, "family-a")).rejects.toThrow(
      "no new story was requested",
    );
  });
});
