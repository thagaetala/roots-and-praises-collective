import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useFamilyUpdates, useFamilyWorkspace, type Family } from "@/hooks/use-family-workspace";

const backend = vi.hoisted(() => ({
  tables: {} as Record<string, unknown[]>,
  reads: [] as string[],
}));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from: (table: string) => {
      const query = {
        select: () => query,
        eq: () => query,
        order: () => {
          backend.reads.push(table);
          return Promise.resolve({ data: backend.tables[table] ?? [], error: null });
        },
      };
      return query;
    },
  },
}));

const photo = (n: number) => ({
  id: `photo-${n}`,
  web_storage_path: `fam/${n}.webp`,
  thumb_storage_path: `fam/${n}.thumb.webp`,
  media_person_tags: [],
});
const family = { id: "fam", cover_storage_path: "fam/cover.webp" } as Family;

beforeEach(() => {
  backend.reads = [];
  backend.tables = {
    media: Array.from({ length: 50 }, (_, n) => photo(n)),
    persons: [
      {
        id: "gogo",
        avatar_storage_path: "fam/people/gogo.webp",
        person_clan_affiliations: [],
        person_cultural_affiliations: [],
      },
    ],
    family_roles: [
      {
        user_id: "me",
        role: "owner",
        profiles: { id: "me", avatar_storage_path: "profiles/me/a.webp" },
      },
    ],
  };
});

const open = async () => {
  const client = new QueryClient();
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  const { result } = renderHook(
    () => ({ workspace: useFamilyWorkspace(family, "me"), updates: useFamilyUpdates("fam") }),
    { wrapper },
  );
  await waitFor(() => expect(result.current.workspace.data).not.toBeNull());
  return result;
};

describe("opening a family space", () => {
  it("keeps where each photo is stored, and never a link that works without signing in", async () => {
    const { data } = (await open()).current.workspace;
    expect(data?.personPhotos).toEqual({ gogo: "fam/people/gogo.webp" });
    expect(data?.memberProfiles[0]?.avatar_storage_path).toBe("profiles/me/a.webp");
    expect(JSON.stringify(data)).not.toMatch(/https?:|token=/);
  });

  it("reloads only the records an edit touched", async () => {
    const result = await open();
    backend.reads = [];
    backend.tables["albums"] = [{ id: "album" }];
    act(() => result.current.updates.refresh("albums"));
    await waitFor(() => expect(result.current.workspace.data?.albums).toHaveLength(1));
    expect(backend.reads).toEqual(["albums"]);
  });
});
