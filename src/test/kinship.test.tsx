import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { KinshipLabel, KinshipPath } from "@/components/kinship";
import { TreeSection } from "@/components/workspace/tree-section";
import type { FamilyWorkspace } from "@/hooks/use-family-workspace";
import { permissionsFor } from "@/lib/heritage-permissions";
import { findKinship, type FamilyLink, type Person, type TreeFilter } from "@/lib/heritage-data";

vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));
vi.mock("@/hooks/use-heritage-lookups", async (load) => ({
  ...(await load<typeof import("@/hooks/use-heritage-lookups")>()),
  useHeritageLookups: () => ({ data: undefined }),
}));

const person = (id: string, full_name: string, gender = "male") =>
  ({
    id,
    full_name,
    gender,
    surname: "",
    maiden_surname: "",
    married_surname: "",
    birth_year: null,
    death_year: null,
    clans: [],
    cultures: [],
  }) as unknown as Person;
const people = [
  person("me", "Neo"),
  person("dad", "Thabo"),
  person("gran", "Lerato", "female"),
  person("uncle", "Sipho"),
  person("cousin", "Zola", "female"),
  person("stranger", "Kabelo"),
];
const parentLinks = [
  ["dad", "me"],
  ["gran", "dad"],
  ["gran", "uncle"],
  ["uncle", "cousin"],
].map(([parent = "", child = ""]) => ({
  id: `${parent}-${child}`,
  parent_person_id: parent,
  child_person_id: child,
  parentage_type_code: "biological",
}));
const relationships = parentLinks.map((link) => ({
  person_id: link.parent_person_id,
  related_person_id: link.child_person_id,
  relationship_type: "parent",
  subtype: "biological",
})) as FamilyLink[];

describe("how someone is related on their profile", () => {
  it("says it at once, and opens anyone on the path", () => {
    const kinship = findKinship("me", "cousin", people, relationships)!;
    const onOpenPerson = vi.fn();
    render(
      <>
        <KinshipLabel kinship={kinship} />
        <KinshipPath kinship={kinship} people={people} onOpenPerson={onOpenPerson} />
      </>,
    );
    expect(screen.getByText("Your first cousin")).toBeInTheDocument();
    expect(screen.queryByRole("list")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "See path" }));
    const stops = within(screen.getByRole("list", { name: "How you are related" }));
    expect(stops.getAllByRole("listitem").map((item) => item.textContent)).toEqual([
      "You",
      "Thabofather",
      "Siphobrother",
      "Zoladaughter",
    ]);
    fireEvent.click(stops.getByRole("button", { name: /Sipho/ }));
    expect(onOpenPerson).toHaveBeenCalledWith("uncle");
  });
});

describe("whom the tree shows", () => {
  const show = (myPersonId: string | null, filter: TreeFilter, personSearch?: string) => {
    const handlers = { onTreeChange: vi.fn(), onOpen: vi.fn(), onOpenPerson: vi.fn() };
    render(
      <TreeSection
        data={
          {
            family: { id: "family" },
            people,
            parentLinks,
            relationships,
            unions: [],
            roles: [{ id: "role", user_id: "user", person_id: myPersonId }],
            myPersonId,
            personPhotos: {},
          } as unknown as FamilyWorkspace
        }
        permissions={permissionsFor("viewer")}
        personSearch={personSearch}
        personId={undefined}
        chosenView="focus"
        focusId={undefined}
        filter={filter}
        onPersonSearchChange={vi.fn()}
        {...handlers}
      />,
    );
    return handlers;
  };
  it("invites someone who is not linked to find themselves, and offers no filters", () => {
    const { onOpen } = show(null, "ancestors");
    expect(screen.queryByRole("button", { name: "My direct ancestors" })).not.toBeInTheDocument();
    fireEvent.click(
      screen.getByRole("button", {
        name: "Find yourself on the tree to see how everyone is related to you",
      }),
    );
    expect(onOpen).toHaveBeenCalledWith({ mode: "find-myself" });
  });
  it("lists only the direct line, one generation after another", () => {
    const { onOpenPerson } = show("me", "ancestors");
    expect(
      screen.getAllByRole("region").map((region) => [
        region.getAttribute("aria-label"),
        within(region)
          .getAllByRole("listitem")
          .map((item) => item.querySelector(".text-lg")?.textContent),
      ]),
    ).toEqual([
      ["You", ["Neo"]],
      ["Your parents", ["Thabo"]],
      ["Your grandparents", ["Lerato"]],
    ]);
    expect(screen.getByText(/3 of 6 people/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Lerato/ }));
    expect(onOpenPerson).toHaveBeenCalledWith("gran");
  });
  it("leaves out people no family link reaches, and says where to look for them", () => {
    const { onTreeChange } = show("me", "related", "Kabelo");
    expect(screen.getByText(/5 of 6 people/)).toBeInTheDocument();
    expect(screen.getByText(/Choose Everyone to search the whole tree/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Everyone" }));
    expect(onTreeChange).toHaveBeenCalledWith({ filter: "everyone" });
  });
});
