import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

const LINK_LIFETIME_SECONDS = 3600;
// Links are replaced well before they stop working.
const RENEW_AFTER_MS = 45 * 60_000;
// Keeps each request a modest size for a family with many hundreds of files.
const PATHS_PER_REQUEST = 500;

type SignedLinks = Record<string, { url: string; signedAt: number }>;

async function signPaths(paths: string[]): Promise<SignedLinks> {
  const batches: string[][] = [];
  for (let start = 0; start < paths.length; start += PATHS_PER_REQUEST)
    batches.push(paths.slice(start, start + PATHS_PER_REQUEST));
  const signedAt = Date.now();
  const results = await Promise.all(
    batches.map(async (batch) => {
      const { data, error } = await supabase.storage
        .from("heritage-media")
        .createSignedUrls(batch, LINK_LIFETIME_SECONDS);
      if (error) throw error;
      return data;
    }),
  );
  return Object.fromEntries(
    results
      .flat()
      .flatMap(({ path, signedUrl }) =>
        path && signedUrl ? [[path, { url: signedUrl, signedAt }]] : [],
      ),
  );
}

const oldestLink = (links: SignedLinks | undefined) =>
  Math.min(Date.now(), ...Object.values(links ?? {}).map((link) => link.signedAt));

/**
 * Private links for every stored file a screen shows, requested together. Files that already
 * have a link keep it, so adding one photo does not download all the others again.
 */
export function useSignedFiles(scope: string, paths: (string | null | undefined)[]) {
  const queryClient = useQueryClient();
  const wanted = [...new Set(paths.filter((path): path is string => Boolean(path)))].sort();
  const query = useQuery({
    queryKey: ["signed-files", scope, wanted],
    enabled: wanted.length > 0,
    queryFn: async () => {
      const links: SignedLinks = {};
      for (const [, known] of queryClient.getQueriesData<SignedLinks>({
        queryKey: ["signed-files", scope],
      }))
        for (const [path, link] of Object.entries(known ?? {}))
          if (Date.now() - link.signedAt < RENEW_AFTER_MS) links[path] = link;
      const missing = wanted.filter((path) => !links[path]);
      Object.assign(links, missing.length ? await signPaths(missing) : {});
      return Object.fromEntries(
        wanted.flatMap((path) => (links[path] ? [[path, links[path]]] : [])),
      );
    },
    // While a longer list is being signed, the files already on screen keep their links.
    placeholderData: (previous, previousQuery) =>
      previousQuery?.queryKey[1] === scope ? previous : undefined,
    staleTime: ({ state }) => oldestLink(state.data) + RENEW_AFTER_MS - state.dataUpdatedAt,
    refetchInterval: ({ state }) =>
      Math.max(1000, oldestLink(state.data) + RENEW_AFTER_MS - Date.now()),
  });
  return {
    ready: wanted.length === 0 || !query.isPending,
    linkFor: (path: string | null | undefined) => (path && query.data?.[path]?.url) || null,
  };
}
