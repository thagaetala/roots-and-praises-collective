// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { removePrivateFolder } from "@/lib/family-privacy.server";
describe("private file cleanup", () => {
  it("removes nested files and always lists offset zero after a batch", async () => {
    const list = vi
      .fn()
      .mockResolvedValueOnce({
        data: [
          { id: null, name: "nested" },
          { id: "a", name: "one.webp" },
        ],
        error: null,
      })
      .mockResolvedValueOnce({ data: [{ id: "b", name: "two.webp" }], error: null })
      .mockResolvedValue({ data: [], error: null });
    const remove = vi.fn().mockResolvedValue({ error: null });
    const client = {
      storage: { from: () => ({ list, remove }) },
    } as unknown as SupabaseClient<Database>;
    await removePrivateFolder(client, "family");
    expect(remove.mock.calls).toEqual([[["family/nested/two.webp"]], [["family/one.webp"]]]);
    expect(list.mock.calls.every((c) => !c[1].offset)).toBe(true);
  });
  it("refuses completion when any removal fails", async () => {
    const list = vi.fn().mockResolvedValue({ data: [{ id: "a", name: "one.webp" }], error: null });
    const remove = vi.fn().mockResolvedValue({ error: new Error("failed") });
    const client = {
      storage: { from: () => ({ list, remove }) },
    } as unknown as SupabaseClient<Database>;
    await expect(removePrivateFolder(client, "family")).rejects.toThrow("records are still kept");
  });
});
