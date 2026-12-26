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
      const all = backend.tables[table] ?? [];
      let rows = all;
      const query = {
        select: () => query,
        eq: () => query,
        order: () => query,
        range: (from: number, to: number) => {
          rows = rows.slice(from, to + 1);
          return query;
        },
        then: (resolve: (answer: unknown) => void) => {
          backend.reads.push(table);
          // The server never answers with more than 1,000 rows at once.
          resolve({ data: rows.slice(0, 1000), error: null, count: all.length });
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

  it("opens a large tree whole, past the 1,000 rows one answer can hold", async () => {
    backend.tables["persons"] = Array.from({ length: 1500 }, (_, n) => ({
      id: `person-${n}`,
      person_clan_affiliations: [],
      person_cultural_affiliations: [],
    }));
    const { data } = (await open()).current.workspace;
    expect(new Set(data?.people.map((person) => person.id)).size).toBe(1500);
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
