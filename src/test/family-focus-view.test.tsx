import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { FamilyFocusView } from "@/components/family-focus-view";
import { buildFamilyGraph, type FamilyUnion, type Person } from "@/lib/heritage-data";

vi.mock("@/hooks/use-heritage-lookups", async (load) => ({
  ...(await load<typeof import("@/hooks/use-heritage-lookups")>()),
  useHeritageLookups: () => ({ data: undefined }),
}));

const names = { gogo: "Gogo", me: "Thabo", ex: "Dineo", now: "Sara", d1: "Lerato", s1: "Sipho" };
const people = Object.entries(names).map(([id, full_name]) => ({
  id,
  full_name,
  gender: "",
  birth_year: null,
  death_year: null,
  birth_place: "",
  clans: [],
})) as unknown as Person[];
const parent = (parent_person_id: string, child_person_id: string, kind = "biological") => ({
  parent_person_id,
  child_person_id,
  parentage_type_code: kind,
});
const links = [
  parent("gogo", "me", "adoptive"),
  parent("me", "d1"),
  parent("ex", "d1"),
  parent("me", "s1"),
  parent("now", "s1"),
];
const union = (id: string, partner: string, status_code: string) =>
  ({
    id,
    status_code,
    union_type_code: "customary_marriage",
    start_year: 1980,
    end_year: null,
    union_partners: [{ person_id: "me" }, { person_id: partner }],
  }) as FamilyUnion;
const unions = [union("first", "ex", "former"), union("second", "now", "current")];
const handlers = {
  onFocus: vi.fn(),
  onOpenPerson: vi.fn(),
  onEditPerson: vi.fn(),
  onAddRelative: vi.fn(),
};
const view = (id: string, editable = true) => (
  <FamilyFocusView
    person={people.find((person) => person.id === id) as Person}
    people={people}
    parentLinks={links}
    graph={buildFamilyGraph(people, links, unions)}
    photoPaths={{}}
    generation="Generation 2 of 3"
    editable={editable}
    {...handlers}
  />
);
const part = (name: string) => within(screen.getByRole("region", { name }));
const openTab = (name: RegExp) =>
  fireEvent.mouseDown(screen.getByRole("tab", { name }), { button: 0 });

beforeEach(() => {
  vi.clearAllMocks();
  Element.prototype.scrollIntoView = vi.fn();
});

describe("Focus view", () => {
  it("shows parents, the current partner and only the children of that partnership", () => {
    render(view("me"));
    expect(part("Parents").getByRole("button", { name: /Gogo/ })).toHaveTextContent("adoptive");
    expect(screen.getByRole("tab", { name: /Sara/ })).toHaveAttribute("aria-selected", "true");
    expect(part("Children with Sara").getByRole("button", { name: /Sipho/ })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Lerato/ })).not.toBeInTheDocument();
    openTab(/Dineo/);
    expect(part("Children with Dineo").getByRole("button", { name: /Lerato/ })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Sipho/ })).not.toBeInTheDocument();
  });

  it("moves to a tapped relative, and opens the partnership a child came from", () => {
    const { rerender } = render(view("d1"));
    fireEvent.click(part("Parents").getByRole("button", { name: /Thabo/ }));
    expect(handlers.onFocus).toHaveBeenCalledWith("me");
    rerender(view("me"));
    expect(screen.getByRole("heading", { name: "Thabo" })).toHaveFocus();
    expect(screen.getByRole("tab", { name: /Dineo/ })).toHaveAttribute("aria-selected", "true");
  });

  it("offers an Editor the profile, edit and add buttons for the person and partnership shown", () => {
    render(view("me"));
    fireEvent.click(screen.getByRole("button", { name: "View profile" }));
    fireEvent.click(screen.getByRole("button", { name: "Edit Thabo" }));
    fireEvent.click(screen.getByRole("button", { name: "Add relative" }));
    expect(handlers.onOpenPerson).toHaveBeenCalledWith(people[1]);
    expect(handlers.onEditPerson).toHaveBeenCalledWith(people[1]);
    expect(handlers.onAddRelative).toHaveBeenCalledWith(people[1], "second");
  });

  it("lets a Viewer look and move around without changing anything", () => {
    render(view("me", false));
    expect(screen.getByRole("button", { name: "View profile" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^(Edit|Add)/ })).not.toBeInTheDocument();
  });
});
