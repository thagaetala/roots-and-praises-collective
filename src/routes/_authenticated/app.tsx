import { z } from "zod";
import { createFileRoute } from "@tanstack/react-router";
import { useCallback } from "react";
import { HeritageApp } from "@/components/heritage-app";
import {
  changeFamilySearch,
  changePersonSearch as openPersonSearch,
  changeTreeSearch,
} from "@/lib/heritage-data";
import type { GatheringTab } from "@/lib/gatherings";

export const Route = createFileRoute("/_authenticated/app")({
  validateSearch: z.object({
    family: z.string().uuid().optional(),
    section: z.string().optional(),
    invite: z.string().uuid().optional(),
    album: z.string().uuid().optional(),
    personSearch: z.string().optional(),
    person: z.string().uuid().optional(),
    treeView: z.string().optional(),
    focus: z.string().uuid().optional(),
    treeFilter: z.string().optional(),
    clanSearch: z.string().optional(),
    gathering: z.string().uuid().optional(),
    gatheringTab: z.string().optional(),
  }),
  head: () => ({
    meta: [
      { title: "Your family space · Setlogo" },
      {
        name: "description",
        content: "Keep your family's heritage together in a private family space.",
      },
      { property: "og:title", content: "Your family space · Setlogo" },
      { property: "og:description", content: "Your family's stories, gathered together." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AppRoute,
});

function AppRoute() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const { signedInUserId } = Route.useRouteContext();
  const changeSection = useCallback(
    (section: string) => {
      void navigate({
        to: ".",
        search: (previous) => {
          const {
            person: _person,
            gathering: _gathering,
            gatheringTab: _gatheringTab,
            ...rest
          } = previous;
          return { ...rest, section };
        },
      });
    },
    [navigate],
  );
  const changeFamily = useCallback(
    (family: string, section?: string) => {
      void navigate({
        to: ".",
        search: (previous) => changeFamilySearch(previous, family, section),
      });
    },
    [navigate],
  );
  const changeAlbum = useCallback(
    (album: string, section?: string) => {
      void navigate({
        to: ".",
        search: (previous) => {
          const { album: _oldAlbum, ...rest } = previous;
          return { ...rest, ...(album ? { album } : {}), ...(section ? { section } : {}) };
        },
      });
    },
    [navigate],
  );
  const changePersonSearch = useCallback(
    (personSearch: string) => {
      void navigate({
        to: ".",
        search: (previous) => {
          const { personSearch: _oldPersonSearch, ...rest } = previous;
          return personSearch ? { ...rest, personSearch } : rest;
        },
        resetScroll: false,
      });
    },
    [navigate],
  );
  const changeClanSearch = useCallback(
    (clanSearch: string) => {
      void navigate({
        to: ".",
        search: (previous) => {
          const { clanSearch: _oldClanSearch, ...rest } = previous;
          return clanSearch ? { ...rest, clanSearch } : rest;
        },
        resetScroll: false,
      });
    },
    [navigate],
  );
  const changePerson = useCallback(
    (person: string, section?: string) => {
      void navigate({
        to: ".",
        search: (previous) => openPersonSearch(previous, person, section),
        resetScroll: Boolean(section),
      });
    },
    [navigate],
  );
  const changeTree = useCallback(
    (change: Parameters<typeof changeTreeSearch>[1]) => {
      void navigate({
        to: ".",
        search: (previous) => changeTreeSearch(previous, change),
        resetScroll: false,
      });
    },
    [navigate],
  );
  const changeGathering = useCallback(
    (gathering: string, tab?: GatheringTab) => {
      void navigate({
        to: ".",
        search: (previous) => {
          const { person: _person, gathering: _gathering, gatheringTab: _tab, ...rest } = previous;
          return {
            ...rest,
            section: "gatherings",
            ...(gathering ? { gathering } : {}),
            ...(gathering && tab && tab !== "details" ? { gatheringTab: tab } : {}),
          };
        },
        // Only another gathering starts at the top; its tabs stay where they are.
        resetScroll: gathering !== search.gathering,
      });
    },
    [navigate, search.gathering],
  );
  const clearInvite = useCallback(() => {
    void navigate({
      to: ".",
      search: (previous) => {
        const { invite: _invite, ...rest } = previous;
        return rest;
      },
    });
  }, [navigate]);

  return (
    <HeritageApp
      userId={signedInUserId}
      {...(search.family ? { familyId: search.family } : {})}
      {...(search.section ? { section: search.section } : {})}
      {...(search.album ? { albumId: search.album } : {})}
      {...(search.personSearch ? { personSearch: search.personSearch } : {})}
      {...(search.clanSearch ? { clanSearch: search.clanSearch } : {})}
      {...(search.person ? { personId: search.person } : {})}
      {...(search.treeView ? { treeView: search.treeView } : {})}
      {...(search.focus ? { focusId: search.focus } : {})}
      {...(search.treeFilter ? { treeFilter: search.treeFilter } : {})}
      {...(search.gathering ? { gatheringId: search.gathering } : {})}
      {...(search.gatheringTab ? { gatheringTab: search.gatheringTab } : {})}
      {...(search.invite ? { inviteToken: search.invite } : {})}
      onSectionChange={changeSection}
      onFamilyChange={changeFamily}
      onAlbumChange={changeAlbum}
      onPersonSearchChange={changePersonSearch}
      onClanSearchChange={changeClanSearch}
      onPersonChange={changePerson}
      onTreeChange={changeTree}
      onGatheringChange={changeGathering}
      onInviteHandled={clearInvite}
    />
  );
}
