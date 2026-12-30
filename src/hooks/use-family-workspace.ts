import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";
import { toFamilyLinks, type Clan, type FamilyLink, type Person } from "@/lib/heritage-data";
import type { Contribution, Gathering, Rsvp } from "@/lib/gatherings";
import type { FamilyRole } from "@/lib/heritage-permissions";

type Tables = Database["public"]["Tables"];
type Row<Name extends keyof Tables> = Tables[Name]["Row"];
type Tagged = { person_ids: string[] };

export type Family = Row<"families">;
export type Profile = Row<"profiles">;

/** What each part of a family space holds. Every part is loaded and refreshed on its own. */
type FamilyRecords = {
  people: Person[];
  /** The people with access; `profiles` is null when their profile can't be read. */
  collaborators: (Row<"family_roles"> & { profiles: Profile | null })[];
  parentLinks: Row<"parent_child_links">[];
  unions: (Row<"unions"> & { union_partners: { person_id: string }[] })[];
  clans: Clan[];
  poetry: Row<"praise_poetry">[];
  albums: Row<"albums">[];
  media: (Row<"media"> & Tagged)[];
  histories: (Row<"oral_histories"> & Tagged)[];
  events: (Row<"timeline_events"> & Tagged)[];
  stories: Row<"family_stories">[];
  invites: Row<"family_invites">[];
  duplicateDismissals: Row<"person_duplicate_dismissals">[];
  gatherings: Gathering[];
  rsvps: Rsvp[];
  contributions: Contribution[];
};
export type FamilyResource = keyof FamilyRecords;

// Records someone else changed appear when the page is next looked at after this long.
const STALE_AFTER_MS = 60_000;

const rowsOf = <T>(result: { data: T[] | null; error: Error | null }) => {
  if (result.error) throw result.error;
  return result.data ?? [];
};
const PAGE_SIZE = 1000;
/** Every row, in pages: one answer holds at most 1,000 and an imported tree can have more. */
async function allRowsOf<T>(
  readPage: (
    from: number,
    to: number,
  ) => PromiseLike<{ data: T[] | null; error: Error | null; count: number | null }>,
) {
  const rows: T[] = [];
  for (;;) {
    const result = await readPage(rows.length, rows.length + PAGE_SIZE - 1);
    const page = rowsOf(result);
    rows.push(...page);
    if (!page.length || rows.length >= (result.count ?? 0)) return rows;
  }
}
const personIds = (tags: { person_id: string }[]) => tags.map((tag) => tag.person_id);
// Clans, identities and spellings are shown in the order they were added.
const oldestFirst = (first: { created_at: string }, second: { created_at: string }) =>
  first.created_at.localeCompare(second.created_at);
const spellingsOf = (variants: { surname_variant: string; created_at: string }[]) =>
  variants.sort(oldestFirst).map((variant) => variant.surname_variant);

const loaders: {
  [Name in FamilyResource]: (familyId: string) => Promise<FamilyRecords[Name]>;
} = {
  people: async (familyId) =>
    (
      await allRowsOf((from, to) =>
        supabase
          .from("persons")
          .select(
            `*, person_clan_affiliations(created_at, clan_profile_id, affiliation_type_code,
            clan_profiles(clan_name, clan_branch, totem, clan_surname_variants(surname_variant, created_at))),
          person_cultural_affiliations(created_at, affiliation_label, language_code)`,
            { count: "exact" },
          )
          .eq("family_id", familyId)
          .order("birth_sort_date", { ascending: true })
          .order("id")
          .range(from, to),
      )
    ).map(
      ({ person_clan_affiliations: clans, person_cultural_affiliations: cultures, ...person }) => ({
        ...person,
        clans: clans.sort(oldestFirst).map(({ clan_profiles: clan, ...link }) => ({
          clan_profile_id: link.clan_profile_id,
          affiliation_type_code: link.affiliation_type_code,
          clan_name: clan.clan_name,
          clan_branch: clan.clan_branch,
          totem: clan.totem,
          surname_variants: spellingsOf(clan.clan_surname_variants),
        })),
        cultures: cultures.sort(oldestFirst).map(({ affiliation_label, language_code }) => ({
          affiliation_label,
          language_code,
        })),
      }),
    ),
  collaborators: async (familyId) =>
    rowsOf(
      await supabase
        .from("family_roles")
        .select("*, profiles(*)")
        .eq("family_id", familyId)
        .order("created_at", { ascending: true }),
    ),
  parentLinks: async (familyId) =>
    allRowsOf((from, to) =>
      supabase
        .from("parent_child_links")
        .select("*", { count: "exact" })
        .eq("family_id", familyId)
        .order("created_at", { ascending: true })
        .order("id")
        .range(from, to),
    ),
  unions: async (familyId) =>
    allRowsOf((from, to) =>
      supabase
        .from("unions")
        .select("*, union_partners(person_id)", { count: "exact" })
        .eq("family_id", familyId)
        .order("created_at", { ascending: true })
        .order("id")
        .range(from, to),
    ),
  clans: async (familyId) =>
    rowsOf(
      await supabase
        .from("clan_profiles")
        .select("*, clan_surname_variants(surname_variant, created_at)")
        .eq("family_id", familyId)
        .order("created_at", { ascending: true }),
    ).map(({ clan_surname_variants: variants, ...clan }) => ({
      ...clan,
      surname_variants: spellingsOf(variants),
    })),
  poetry: async (familyId) =>
    rowsOf(
      await supabase
        .from("praise_poetry")
        .select("*")
        .eq("family_id", familyId)
        .order("created_at", { ascending: true }),
    ),
  albums: async (familyId) =>
    rowsOf(
      await supabase
        .from("albums")
        .select("*")
        .eq("family_id", familyId)
        .order("created_at", { ascending: true }),
    ),
  media: async (familyId) =>
    rowsOf(
      await supabase
        .from("media")
        .select("*, media_person_tags(person_id)")
        .eq("family_id", familyId)
        .order("created_at", { ascending: false }),
    ).map(({ media_person_tags: tags, ...item }) => ({ ...item, person_ids: personIds(tags) })),
  histories: async (familyId) =>
    rowsOf(
      await supabase
        .from("oral_histories")
        .select("*, oral_history_persons(person_id)")
        .eq("family_id", familyId)
        .order("created_at", { ascending: false }),
    ).map(({ oral_history_persons: tags, ...item }) => ({ ...item, person_ids: personIds(tags) })),
  events: async (familyId) =>
    rowsOf(
      await supabase
        .from("timeline_events")
        .select("*, timeline_event_persons(person_id)")
        .eq("family_id", familyId)
        .order("sort_date", { ascending: false }),
    ).map(({ timeline_event_persons: tags, ...item }) => ({
      ...item,
      person_ids: personIds(tags),
    })),
  stories: async (familyId) =>
    rowsOf(
      await supabase
        .from("family_stories")
        .select("*")
        .eq("family_id", familyId)
        .order("created_at", { ascending: false }),
    ),
  duplicateDismissals: async (familyId) =>
    allRowsOf((from, to) =>
      supabase
        .from("person_duplicate_dismissals")
        .select("*", { count: "exact" })
        .eq("family_id", familyId)
        .order("id")
        .range(from, to),
    ),
  gatherings: async (familyId) =>
    rowsOf(
      await supabase
        .from("family_gatherings")
        .select("*")
        .eq("family_id", familyId)
        .order("start_date", { ascending: false })
        .order("id"),
    ),
  // Years of gatherings in a large family can hold more than one answer's worth of rows.
  rsvps: async (familyId) =>
    allRowsOf((from, to) =>
      supabase
        .from("gathering_rsvps")
        .select("*", { count: "exact" })
        .eq("family_id", familyId)
        .order("created_at", { ascending: true })
        .order("id")
        .range(from, to),
    ),
  contributions: async (familyId) =>
    allRowsOf((from, to) =>
      supabase
        .from("gathering_contributions")
        .select("*", { count: "exact" })
        .eq("family_id", familyId)
        .order("created_at", { ascending: true })
        .order("id")
        .range(from, to),
    ),
  invites: async (familyId) =>
    rowsOf(
      await supabase
        .from("family_invites")
        .select("*")
        .eq("family_id", familyId)
        .order("created_at", { ascending: false }),
    ),
};

const recordsKey = (familyId: string, resource: FamilyResource) => ["family", familyId, resource];

function useFamilyResource<Name extends FamilyResource>(familyId: string, resource: Name) {
  return useQuery({
    queryKey: recordsKey(familyId, resource),
    queryFn: () => loaders[resource](familyId),
    enabled: Boolean(familyId),
    staleTime: STALE_AFTER_MS,
  });
}

const historyKey = (familyId: string) => ["family", familyId, "history"];
// Every change to these is written to the family's change history.
const recordedInHistory: FamilyResource[] = ["people", "parentLinks", "unions", "collaborators"];

/**
 * The latest changes to a family's people, links and roles, newest first. Only its Owners can
 * read them, so this is loaded where they are shown and not with the rest of the family.
 */
export function useFamilyHistory(familyId: string, count: number) {
  return useQuery({
    queryKey: [...historyKey(familyId), count],
    queryFn: async () => {
      // One more than is shown tells whether there are older ones.
      const rows = rowsOf(
        await supabase
          .from("audit_logs")
          .select("id, actor_user_id, summary, created_at")
          .eq("family_id", familyId)
          .order("created_at", { ascending: false })
          .order("id")
          .limit(count + 1),
      );
      return { changes: rows.slice(0, count), hasOlder: rows.length > count };
    },
    staleTime: STALE_AFTER_MS,
    placeholderData: keepPreviousData,
  });
}

/** Reloads, or changes at once and then reloads, only the parts of a family an edit touched. */
export function useFamilyUpdates(familyId: string) {
  const queryClient = useQueryClient();
  const refresh = (...resources: FamilyResource[]) => {
    for (const resource of resources)
      void queryClient.invalidateQueries({ queryKey: recordsKey(familyId, resource) });
    if (resources.some((resource) => recordedInHistory.includes(resource)))
      void queryClient.invalidateQueries({ queryKey: historyKey(familyId) });
  };
  return {
    refresh,
    update: <Name extends FamilyResource>(
      resource: Name,
      change: (current: FamilyRecords[Name]) => FamilyRecords[Name],
    ) => {
      queryClient.setQueryData<FamilyRecords[Name]>(recordsKey(familyId, resource), (current) =>
        current ? change(current) : current,
      );
      refresh(resource);
    },
  };
}

const GATHERING_RELOAD_MS = 30_000;

/** Keeps answers and contributions current while gatherings are being looked at. */
export function useLiveGatherings(familyId: string) {
  const queryClient = useQueryClient();
  useEffect(() => {
    const reload = () => {
      if (document.visibilityState !== "visible") return;
      for (const resource of ["gatherings", "rsvps", "contributions"] as const)
        void queryClient.invalidateQueries({ queryKey: recordsKey(familyId, resource) });
    };
    reload();
    const timer = setInterval(reload, GATHERING_RELOAD_MS);
    return () => clearInterval(timer);
  }, [familyId, queryClient]);
}

/** The families someone can open, oldest first, and their own profile. */
export function useAccount(userId: string) {
  const families = useQuery({
    queryKey: ["families", userId],
    queryFn: async () =>
      rowsOf(await supabase.from("families").select("*").order("created_at", { ascending: true })),
    staleTime: STALE_AFTER_MS,
  });
  const profile = useQuery({
    queryKey: ["profile", userId],
    queryFn: async () => {
      const read = () => supabase.from("profiles").select("*").eq("id", userId).maybeSingle();
      let { data, error } = await read();
      if (error) throw error;
      if (!data) {
        // Every account has a profile; add it if signing up didn't.
        await supabase.rpc("ensure_own_profile");
        ({ data, error } = await read());
        if (error) throw error;
      }
      return data;
    },
    staleTime: STALE_AFTER_MS,
  });
  return { families, profile };
}

export type FamilyWorkspace = {
  family: Family;
  role: FamilyRole;
  /** Who the signed-in person is on the tree, once they or an Owner have said so. */
  myPersonId: string | null;
  people: Person[];
  /** Where each person's photo is stored, by person. */
  personPhotos: Record<string, string>;
  roles: FamilyRecords["collaborators"];
  relationships: FamilyLink[];
  parentLinks: FamilyRecords["parentLinks"];
  unions: FamilyRecords["unions"];
  clans: FamilyRecords["clans"];
  poetry: FamilyRecords["poetry"];
  albums: FamilyRecords["albums"];
  media: FamilyRecords["media"];
  histories: FamilyRecords["histories"];
  events: FamilyRecords["events"];
  stories: FamilyRecords["stories"];
  invites: FamilyRecords["invites"];
  duplicateDismissals: FamilyRecords["duplicateDismissals"];
  gatherings: FamilyRecords["gatherings"];
  rsvps: FamilyRecords["rsvps"];
  contributions: FamilyRecords["contributions"];
  memberProfiles: Profile[];
};

/** One family's records; `data` stays null until all of them are there. */
export function useFamilyWorkspace(family: Family | undefined, userId: string) {
  const familyId = family?.id ?? "";
  const people = useFamilyResource(familyId, "people");
  const collaborators = useFamilyResource(familyId, "collaborators");
  const parentLinks = useFamilyResource(familyId, "parentLinks");
  const unions = useFamilyResource(familyId, "unions");
  const clans = useFamilyResource(familyId, "clans");
  const poetry = useFamilyResource(familyId, "poetry");
  const albums = useFamilyResource(familyId, "albums");
  const media = useFamilyResource(familyId, "media");
  const histories = useFamilyResource(familyId, "histories");
  const events = useFamilyResource(familyId, "events");
  const stories = useFamilyResource(familyId, "stories");
  const invites = useFamilyResource(familyId, "invites");
  const duplicateDismissals = useFamilyResource(familyId, "duplicateDismissals");
  const gatherings = useFamilyResource(familyId, "gatherings");
  const rsvps = useFamilyResource(familyId, "rsvps");
  const contributions = useFamilyResource(familyId, "contributions");
  const parts = [
    people,
    collaborators,
    parentLinks,
    unions,
    clans,
    poetry,
    albums,
    media,
    histories,
    events,
    stories,
    invites,
    duplicateDismissals,
    gatherings,
    rsvps,
    contributions,
  ];

  let data: FamilyWorkspace | null = null;
  if (
    family &&
    people.data &&
    collaborators.data &&
    parentLinks.data &&
    unions.data &&
    clans.data &&
    poetry.data &&
    albums.data &&
    media.data &&
    histories.data &&
    events.data &&
    stories.data &&
    invites.data &&
    duplicateDismissals.data &&
    gatherings.data &&
    rsvps.data &&
    contributions.data
  ) {
    const own = collaborators.data.find((member) => member.user_id === userId);
    const ownRole = own?.role;
    data = {
      family,
      role: ownRole === "owner" || ownRole === "editor" ? ownRole : "viewer",
      myPersonId: own?.person_id ?? null,
      people: people.data,
      personPhotos: Object.fromEntries(
        people.data.flatMap((person) =>
          person.avatar_storage_path ? [[person.id, person.avatar_storage_path]] : [],
        ),
      ),
      roles: collaborators.data,
      relationships: toFamilyLinks(parentLinks.data, unions.data),
      parentLinks: parentLinks.data,
      unions: unions.data,
      clans: clans.data,
      poetry: poetry.data,
      albums: albums.data,
      media: media.data,
      histories: histories.data,
      events: events.data,
      stories: stories.data,
      invites: invites.data,
      duplicateDismissals: duplicateDismissals.data,
      gatherings: gatherings.data,
      rsvps: rsvps.data,
      contributions: contributions.data,
      memberProfiles: collaborators.data.flatMap(({ profiles }) => profiles ?? []),
    };
  }
  return {
    data,
    failed: !data && parts.some((part) => part.isError),
    retry: () => {
      for (const part of parts) if (part.isError) void part.refetch();
    },
  };
}
