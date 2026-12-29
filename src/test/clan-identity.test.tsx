import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { ReactElement } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ClanForm, PersonForm } from "@/components/workspace-forms";
import { HeritageSection } from "@/components/workspace/heritage-section";
import type { FamilyWorkspace } from "@/hooks/use-family-workspace";
import {
  addCulture,
  addSurnameVariants,
  changeFamilySearch,
  clanNamesOf,
  findByName,
  findClans,
  spellingFound,
  type Clan,
  type Person,
} from "@/lib/heritage-data";
import { permissionsFor } from "@/lib/heritage-permissions";

const rpc = vi.hoisted(() => vi.fn());
vi.mock("@/integrations/supabase/client", () => ({ supabase: { rpc } }));
vi.mock("@/hooks/use-heritage-lookups", async (load) => {
  const actual = await load<typeof import("@/hooks/use-heritage-lookups")>();
  const choices = (codes: string[]) =>
    codes.map((code) => ({ code, label: code, is_active: true }));
  return {
    ...actual,
    useHeritageLookups: () => ({
      data: {
        ...actual.noLookups,
        languages: choices(["st", "zu"]),
        clan_affiliation_types: choices(["paternal", "maternal", "marital", "adopted"]),
      },
    }),
  };
});

const clan = (id: string, clan_name: string, surname_variants: string[], more = {}) =>
  ({
    id,
    clan_name,
    clan_branch: "",
    totem: "",
    ancestral_village: "",
    province: "",
    traditional_leadership: "",
    language_code: null,
    origin_story: "",
    surname_variants,
    ...more,
  }) as Clan;
const mokoena = clan("mokoena", "Bakoena", ["Mokoena", "Mokwena"], {
  clan_branch: "Mopeli",
  totem: "Kwena",
  ancestral_village: "Witsieshoek",
  province: "Free State",
  traditional_leadership: "Mopeli royal house",
  language_code: "st",
  origin_story: "They followed the river.",
});
const khumalo = clan("khumalo", "Khumalo", ["Kumalo"]);
const clans = [mokoena, khumalo];
const belongs = (to: Clan, affiliation_type_code: string | null) => ({
  ...to,
  clan_profile_id: to.id,
  affiliation_type_code,
});
const lerato = {
  id: "lerato",
  full_name: "Lerato Dube",
  surname: "Dube",
  praise_name: "",
  birth_year: null,
  birth_precision_code: "unknown",
  death_year: null,
  death_precision_code: "unknown",
  is_living: true,
  clans: [belongs(mokoena, "paternal"), belongs(khumalo, "maternal")],
  cultures: [
    { affiliation_label: "Sotho", language_code: "st" },
    { affiliation_label: "Zulu", language_code: "zu" },
  ],
} as unknown as Person;

const show = (element: ReactElement) =>
  render(<QueryClientProvider client={new QueryClient()}>{element}</QueryClientProvider>);
const showPerson = (person?: Person, family = clans) => {
  const saved = vi.fn();
  show(
    <PersonForm
      familyId="family"
      familyCountry="ZA"
      people={[]}
      clans={family}
      {...(person ? { person } : {})}
      onSaved={saved}
    />,
  );
  return saved;
};
const type = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
const press = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
const sent = (name: string) => rpc.mock.calls.find(([called]) => called === name)?.[1];

beforeEach(() => {
  rpc.mockReset();
  rpc.mockResolvedValue({ data: "saved", error: null });
});

describe("surname variants", () => {
  it("keeps each spelling as its own entry, once", () => {
    expect(addSurnameVariants(["Mokoena"], " Mokwena, mokoena ,, Mo  Kwena")).toEqual([
      "Mokoena",
      "Mokwena",
      "Mo Kwena",
    ]);
  });

  it("finds a clan, and its people, by an old spelling", () => {
    expect(findClans(clans, "mokw")).toEqual([mokoena]);
    expect(findClans(clans, "KUMALO")).toEqual([khumalo]);
    expect(findClans(clans, " ")).toEqual(clans);
    expect(findClans(clans, "Dlamini")).toEqual([]);

    const other = { full_name: "Thabo Mokwena", clans: [] };
    expect(findByName([lerato, other], "mokwena")).toEqual([lerato, other]);
    expect(spellingFound(lerato, "mokwena")).toBe("Mokwena");
    expect(spellingFound(other, "mokwena")).toBeUndefined();
    expect(findByName([lerato, other], "nobody")).toEqual([]);
  });

  it("starts without the old clan search in another family", () => {
    expect(changeFamilySearch({ family: "a", clanSearch: "mok" }, "b")).toEqual({ family: "b" });
  });
});

describe("clan form", () => {
  it("saves every detail, with a spelling that was typed but not added yet", async () => {
    const saved = vi.fn();
    show(<ClanForm familyId="family" onSaved={saved} />);
    type("Clan name", " Bakoena ");
    type("Branch (optional)", "Mopeli");
    type("Totem: seboko or sereto (optional)", "Kwena");
    type("Another spelling of the surname", "Mokoena");
    press("Add: Another spelling of the surname");
    type("Another spelling of the surname", "Mokwena");
    type("Ancestral village (optional)", "Witsieshoek");
    type("Province or region (optional)", "Free State");
    type("Traditional leadership (optional)", "Mopeli royal house");
    type("Language", "st");
    type("Origin story", "They followed the river.");
    press("Save clan details");
    await waitFor(() => expect(saved).toHaveBeenCalledOnce());
    expect(sent("save_clan")).toEqual({
      p_family_id: "family",
      p_clan: {
        clan_name: "Bakoena",
        clan_branch: "Mopeli",
        totem: "Kwena",
        ancestral_village: "Witsieshoek",
        province: "Free State",
        traditional_leadership: "Mopeli royal house",
        language_code: "st",
        origin_story: "They followed the river.",
      },
      p_surname_variants: ["Mokoena", "Mokwena"],
    });
  });

  it("removes one spelling and leaves the rest of the clan as it was", async () => {
    const saved = vi.fn();
    show(<ClanForm familyId="family" clan={mokoena} onSaved={saved} />);
    press("Remove spelling Mokoena");
    press("Save clan details");
    await waitFor(() => expect(saved).toHaveBeenCalledOnce());
    expect(sent("save_clan")).toMatchObject({
      p_clan_id: "mokoena",
      p_clan: { clan_branch: "Mopeli", totem: "Kwena", origin_story: "They followed the river." },
      p_surname_variants: ["Mokwena"],
    });
  });
});

describe("a person's clans and cultural identities", () => {
  it("keeps all of them when something else is edited", async () => {
    const saved = showPerson(lerato);
    type("First & middle name(s)", "Lerato M Dube");
    press("Save family member");
    await waitFor(() => expect(saved).toHaveBeenCalledOnce());
    expect(sent("save_person")).toMatchObject({
      p_clans: [
        { clan_profile_id: "mokoena", affiliation_type_code: "paternal" },
        { clan_profile_id: "khumalo", affiliation_type_code: "maternal" },
      ],
      p_cultures: lerato.cultures,
    });
  });

  it("links a listed clan and one that is new to the family", async () => {
    const saved = showPerson();
    type("First & middle name(s)", "Neo");
    press("Add a clan");
    const first = within(screen.getByRole("group", { name: "Clan 1" }));
    fireEvent.change(first.getByLabelText("Clan"), { target: { value: "mokoena" } });
    fireEvent.change(first.getByLabelText("How they belong"), { target: { value: "marital" } });
    press("Add another clan");
    const second = within(screen.getByRole("group", { name: "Clan 2" }));
    fireEvent.change(second.getByLabelText("Clan"), { target: { value: "new" } });
    fireEvent.change(second.getByLabelText("Clan name"), { target: { value: "Batlokwa" } });
    press("Add family member");
    await waitFor(() => expect(saved).toHaveBeenCalledOnce());
    expect(sent("save_person").p_clans).toEqual([
      { clan_profile_id: "mokoena", affiliation_type_code: "marital" },
      { clan_name: "Batlokwa", affiliation_type_code: null },
    ]);
  });

  it("accepts any wording beside the suggestions, and none at all", async () => {
    const saved = showPerson();
    type("First & middle name(s)", "Neo");
    press("Add Zulu");
    type("Language for Zulu (optional)", "");
    type("A cultural identity in your own words", "Kimberley family");
    press("Add family member");
    await waitFor(() => expect(saved).toHaveBeenCalledOnce());
    expect(sent("save_person")).toMatchObject({
      p_clans: [],
      p_cultures: [
        { affiliation_label: "Zulu", language_code: null },
        { affiliation_label: "Kimberley family", language_code: null },
      ],
    });
    expect(addCulture(lerato.cultures, { affiliation_label: "zulu", language_code: null })).toBe(
      lerato.cultures,
    );
  });
});

describe("the family's clans", () => {
  const showSection = (role: "editor" | "viewer", clanSearch?: string) =>
    show(
      <HeritageSection
        data={{ clans, people: [lerato], poetry: [] } as unknown as FamilyWorkspace}
        permissions={permissionsFor(role)}
        clanSearch={clanSearch}
        onClanSearchChange={() => {}}
        onOpen={() => {}}
        onOpenPerson={() => {}}
      />,
    );

  it("shows every clan with its details, and lets a Viewer only read them", () => {
    showSection("viewer");
    const card = within(screen.getByRole("article", { name: "Bakoena" }));
    for (const text of [
      "Mopeli",
      "Kwena",
      "Mokwena",
      "Witsieshoek, Free State",
      "Mopeli royal house",
      "st",
      "They followed the river.",
    ])
      expect(card.getByText(text)).toBeInTheDocument();
    expect(screen.getByRole("article", { name: "Khumalo" })).toBeInTheDocument();
    expect(screen.getByText("paternal: Bakoena (Mopeli)")).toBeInTheDocument();
    expect(screen.getByText("maternal: Khumalo")).toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    expect(clanNamesOf(lerato)).toBe("Bakoena · Khumalo");
  });

  it("narrows to the clan with that surname spelling", () => {
    showSection("editor", "mokwena");
    expect(screen.getByRole("button", { name: "Edit clan details: Bakoena" })).toBeInTheDocument();
    expect(screen.queryByRole("article", { name: "Khumalo" })).not.toBeInTheDocument();
  });
});
