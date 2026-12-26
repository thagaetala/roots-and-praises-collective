import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { WhoIsWho } from "@/components/who-is-who";
import { RelationshipForm } from "@/components/workspace-forms";
import type { FamilyLink, FamilyUnion, Person } from "@/lib/heritage-data";

const backend = vi.hoisted(() => ({ rpc: vi.fn(), insert: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    rpc: backend.rpc,
    from: () => ({ insert: (draft: unknown) => ({ select: () => backend.insert(draft) }) }),
  },
}));
vi.mock("@/hooks/use-heritage-lookups", async (load) => {
  const choices = (codes: string[]) =>
    codes.map((code) => ({ code, label: code, is_active: true }));
  return {
    ...(await load<typeof import("@/hooks/use-heritage-lookups")>()),
    useHeritageLookups: () => ({
      data: {
        parentage_types: choices(["biological", "adoptive", "step", "foster", "guardian"]),
        union_types: choices(["civil_marriage", "unmarried_partner"]),
        union_statuses: choices(["current", "former", "widowed", "separated"]),
        certainty_levels: choices(["confirmed", "oral_tradition", "uncertain", "disputed"]),
      },
    }),
  };
});

const people = ["parent", "partner", "child", "other"].map((id) => ({
  id,
  full_name: id,
})) as Person[];
const union = {
  id: "union",
  status_code: "former",
  start_year: 1980,
  union_partners: [{ person_id: "parent" }, { person_id: "partner" }],
} as FamilyUnion;
const show = (links: FamilyLink[] = []) => {
  const onSaved = vi.fn();
  render(
    <QueryClientProvider client={new QueryClient()}>
      <RelationshipForm
        familyId="family"
        people={people}
        relationships={links}
        unions={[union]}
        onSaved={onSaved}
      />
    </QueryClientProvider>,
  );
  fireEvent.change(screen.getByLabelText("First family member"), { target: { value: "parent" } });
  fireEvent.change(screen.getByLabelText("Second family member"), { target: { value: "child" } });
  return onSaved;
};
beforeEach(() => {
  vi.resetAllMocks();
  backend.rpc.mockResolvedValue({ data: "union", error: null });
  backend.insert.mockResolvedValue({ data: [{ id: "link" }], error: null });
});

describe("genealogy forms", () => {
  it("saves a guardian parent link with optional union and source evidence", async () => {
    const saved = show();
    fireEvent.change(screen.getByLabelText("Kind of parent"), { target: { value: "guardian" } });
    fireEvent.change(screen.getByLabelText("Parents' partnership (optional)"), {
      target: { value: "union" },
    });
    fireEvent.change(screen.getByLabelText("Certainty"), { target: { value: "oral_tradition" } });
    fireEvent.change(screen.getByLabelText("Source notes (optional)"), {
      target: { value: "Remembered" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save family connection" }));
    await waitFor(() => expect(saved).toHaveBeenCalledOnce());
    expect(backend.insert).toHaveBeenCalledWith({
      family_id: "family",
      parent_person_id: "parent",
      child_person_id: "child",
      union_id: "union",
      parentage_type_code: "guardian",
      certainty_code: "oral_tradition",
      source_notes: "Remembered",
    });
  });
  it("creates a dated partnership through one atomic call", async () => {
    const saved = show();
    fireEvent.change(screen.getByLabelText("How are they connected?"), {
      target: { value: "spouse" },
    });
    fireEvent.change(screen.getByLabelText("Kind of partnership"), {
      target: { value: "unmarried_partner" },
    });
    fireEvent.change(screen.getByLabelText("Start year (optional)"), { target: { value: "1980" } });
    fireEvent.change(screen.getByLabelText("End year (optional)"), { target: { value: "1990" } });
    fireEvent.click(screen.getByRole("button", { name: "Save family connection" }));
    await waitFor(() => expect(saved).toHaveBeenCalledOnce());
    expect(backend.rpc).toHaveBeenCalledWith(
      "save_union",
      expect.objectContaining({
        p_start_year: 1980,
        p_end_year: 1990,
        p_union_type: "unmarried_partner",
      }),
    );
    expect(backend.insert).not.toHaveBeenCalled();
  });
  it("leaves the first parent's partnership behind when another parent is chosen", async () => {
    const saved = show();
    fireEvent.change(screen.getByLabelText("Parents' partnership (optional)"), {
      target: { value: "union" },
    });
    fireEvent.change(screen.getByLabelText("First family member"), { target: { value: "other" } });
    fireEvent.click(screen.getByRole("button", { name: "Save family connection" }));
    await waitFor(() => expect(saved).toHaveBeenCalledOnce());
    expect(backend.insert).toHaveBeenCalledWith(
      expect.objectContaining({ parent_person_id: "other", union_id: null }),
    );
  });
  it("keeps the certainty and notes when the kind of connection changes", async () => {
    const saved = show();
    fireEvent.change(screen.getByLabelText("Certainty"), { target: { value: "disputed" } });
    fireEvent.change(screen.getByLabelText("Source notes (optional)"), {
      target: { value: "From aunt" },
    });
    fireEvent.change(screen.getByLabelText("How are they connected?"), {
      target: { value: "spouse" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save family connection" }));
    await waitFor(() => expect(saved).toHaveBeenCalledOnce());
    expect(backend.rpc).toHaveBeenCalledWith(
      "save_union",
      expect.objectContaining({ p_certainty: "disputed", p_notes: "From aunt" }),
    );
  });
  it("names both relatives when a link would make someone their own ancestor", async () => {
    const saved = show([
      { id: "a", person_id: "child", related_person_id: "other", relationship_type: "parent" },
      { id: "b", person_id: "other", related_person_id: "parent", relationship_type: "parent" },
    ] as FamilyLink[]);
    fireEvent.click(screen.getByRole("button", { name: "Save family connection" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "child is already a parent, grandparent or older ancestor of parent",
    );
    expect(backend.insert).not.toHaveBeenCalled();
    expect(saved).not.toHaveBeenCalled();
  });
  it("tells apart relatives who share a name when choosing whom to connect", () => {
    const relatives = [
      { id: "old", full_name: "Motsake Thobejane", birth_year: null },
      { id: "cousin", full_name: "Motsake Thobejane", birth_year: null },
      { id: "piet", full_name: "Piet Thobejane", birth_year: 1940 },
      { id: "uncle", full_name: "Klaas Thobejane", birth_year: null },
    ] as Person[];
    render(
      <QueryClientProvider client={new QueryClient()}>
        <WhoIsWho
          people={relatives}
          parentLinks={[
            { parent_person_id: "old", child_person_id: "piet" },
            { parent_person_id: "uncle", child_person_id: "cousin" },
          ]}
        >
          <RelationshipForm
            familyId="family"
            people={relatives}
            relationships={[]}
            onSaved={vi.fn()}
          />
        </WhoIsWho>
      </QueryClientProvider>,
    );
    const names = [...screen.getByLabelText("First family member").querySelectorAll("option")].map(
      (option) => option.textContent,
    );
    expect(names.slice(1)).toEqual([
      "Motsake Thobejane · parent of Piet Thobejane",
      "Motsake Thobejane · child of Klaas Thobejane",
      "Piet Thobejane · born 1940",
      "Klaas Thobejane · parent of Motsake Thobejane",
    ]);
  });
  it("shows the ancestry trigger's message instead of hiding it", async () => {
    backend.insert.mockResolvedValue({
      data: null,
      error: {
        code: "23514",
        message:
          "This connection would create circular ancestry. A person cannot be their own ancestor.",
      },
    });
    const saved = show();
    fireEvent.click(screen.getByRole("button", { name: "Save family connection" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("circular ancestry");
    expect(saved).not.toHaveBeenCalled();
  });
  it("refuses end years before start years without writing anything", async () => {
    show();
    fireEvent.change(screen.getByLabelText("How are they connected?"), {
      target: { value: "spouse" },
    });
    fireEvent.change(screen.getByLabelText("Start year (optional)"), { target: { value: "1990" } });
    fireEvent.change(screen.getByLabelText("End year (optional)"), { target: { value: "1980" } });
    fireEvent.click(screen.getByRole("button", { name: "Save family connection" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("end year cannot be before");
    expect(backend.rpc).not.toHaveBeenCalled();
  });
});
