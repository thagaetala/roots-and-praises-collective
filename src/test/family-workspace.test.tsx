import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useFamilyUpdates, useFamilyWorkspace, type Family } from "@/hooks/use-family-workspace";

const backend = vi.hoisted(() => ({
  tables: {} as Record<string, unknown[]>,
  reads: [] as string[],
  sign: vi.fn(),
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
    storage: { from: () => ({ createSignedUrls: backend.sign }) },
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
  backend.sign.mockReset();
  backend.sign.mockImplementation((paths: string[]) =>
    Promise.resolve({
      data: paths.map((path) => ({ path, signedUrl: `link:${path}`, error: null })),
      error: null,
    }),
  );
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
  it("asks once for the links to 50 photos, their previews, the cover and every portrait", async () => {
    const result = await open();
    expect(backend.sign).toHaveBeenCalledOnce();
    expect(backend.sign.mock.calls[0]?.[0]).toHaveLength(103);
    const { data } = result.current.workspace;
    expect(data?.media[0]).toMatchObject({
      signedUrl: "link:fam/0.webp",
      thumbUrl: "link:fam/0.thumb.webp",
    });
    expect(data?.personPhotos).toEqual({ gogo: "link:fam/people/gogo.webp" });
    expect(data?.coverUrl).toBe("link:fam/cover.webp");
    expect(data?.memberProfiles[0]?.avatarUrl).toBe("link:profiles/me/a.webp");
  });

  it("reloads only the records an edit touched", async () => {
    const result = await open();
    backend.reads = [];
    backend.tables["albums"] = [{ id: "album" }];
    act(() => result.current.updates.refresh("albums"));
    await waitFor(() => expect(result.current.workspace.data?.albums).toHaveLength(1));
    expect(backend.reads).toEqual(["albums"]);
    expect(backend.sign).toHaveBeenCalledOnce();
  });

  it("asks only for a new photo's links, leaving the others in place", async () => {
    const result = await open();
    backend.tables["media"]?.unshift(photo(50));
    act(() => result.current.updates.refresh("media"));
    await waitFor(() =>
      expect(result.current.workspace.data?.media[0]?.thumbUrl).toBe("link:fam/50.thumb.webp"),
    );
    expect(result.current.workspace.data?.media[1]?.thumbUrl).toBe("link:fam/0.thumb.webp");
    expect(backend.sign.mock.calls[1]?.[0]).toEqual(["fam/50.thumb.webp", "fam/50.webp"]);
  });
});
