import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { PersonProfile } from "@/components/person-profile";
import { getRelatives, toFamilyLinks, type FamilyUnion, type Person } from "@/lib/heritage-data";

const deleted = vi.hoisted(() => vi.fn());
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from: (table: string) => ({
      delete: () => ({
        eq: (_column: string, id: string) => ({
          eq: () => ({
            select: () => {
              deleted(table, id);
              return Promise.resolve({ data: [{ id }], error: null });
            },
          }),
        }),
      }),
    }),
  },
}));
vi.mock("@/hooks/use-heritage-lookups", async (load) => ({
  ...(await load<typeof import("@/hooks/use-heritage-lookups")>()),
  useHeritageLookups: () => ({ data: undefined }),
}));

const names = { me: "Lerato", mum: "Dineo", ex: "Thabo", now: "Sipho" };
const people = Object.entries(names).map(([id, full_name]) => ({
  id,
  full_name,
  family_id: "family",
  gender: "",
  birth_year: null,
  death_year: null,
  is_living: true,
  clans: [],
  cultures: [],
})) as unknown as Person[];
const saved = { family_id: "family", created_at: "", updated_at: "" };
const parentLinks = [
  {
    ...saved,
    id: "mum-link",
    parent_person_id: "mum",
    child_person_id: "me",
    union_id: null,
    parentage_type_code: "adoptive",
    certainty_code: "oral_tradition",
    source_notes: "Gogo told us",
  },
];
const union = (id: string, partner: string, status_code: string): FamilyUnion => ({
  ...saved,
  id,
  import_uid: null,
  union_type_code: "customary_marriage",
  status_code,
  union_order: 1,
  start_year: 1980,
  end_year: null,
  location: "",
  certainty_code: "confirmed",
  notes: "",
  union_partners: [{ person_id: "me" }, { person_id: partner }],
});
const unions = [union("first-union", "ex", "former"), union("second-union", "now", "current")];

function show(access: { canEdit: boolean; canDelete: boolean }, imported?: Partial<Person>) {
  const handlers = { onEditConnection: vi.fn(), onConnectionRemoved: vi.fn() };
  const nothing = () => {};
  render(
    <QueryClientProvider client={new QueryClient()}>
      <PersonProfile
        person={{ ...(people[0] as Person), ...imported }}
        data={{ people, personPhotos: {}, media: [], histories: [], memberProfiles: [] }}
        relatives={getRelatives("me", people, parentLinks, unions)}
        connections={toFamilyLinks(parentLinks, unions)}
        {...access}
        {...handlers}
        onPersonDeleted={nothing}
        onOpenPerson={nothing}
        onOpenTimeline={nothing}
        onClose={nothing}
        onEdit={nothing}
        onAddConnection={nothing}
        onPhotoSaved={nothing}
      />
    </QueryClientProvider>,
  );
  return handlers;
}
const card = (name: string) => {
  const item = screen.getByRole("button", { name: new RegExp(`${name} (Partner|Parent)`) });
  return within(item.closest("li") as HTMLElement);
};
beforeEach(() => deleted.mockClear());

describe("family connections on a profile", () => {
  it("shows imported dates, married surname, places and notes", () => {
    show(
      { canEdit: false, canDelete: false },
      {
        birth_year: 1938,
        birth_precision_code: "circa",
        birth_month: null,
        birth_day: null,
        death_year: 2001,
        death_precision_code: "year",
        death_month: null,
        death_day: null,
        is_living: false,
        birth_place: "Marble Hall",
        resting_place: "Family cemetery",
        married_surname: "Mokoena",
        biography: "A family memory\n\nBurial date: 2 JAN 2001",
      },
    );
    expect(screen.getByText("c. 1938")).toBeInTheDocument();
    expect(screen.getByText("2001")).toBeInTheDocument();
    expect(screen.getByText("Birthplace: Marble Hall")).toBeInTheDocument();
    expect(screen.getByText("Resting place: Family cemetery")).toBeInTheDocument();
    expect(screen.getByText("Married surname: Mokoena")).toBeInTheDocument();
    expect(screen.getByText(/Burial date: 2 JAN 2001/)).toBeInTheDocument();
  });
  it("shows each partnership and parent link beside that relative", () => {
    show({ canEdit: true, canDelete: false });
    expect(screen.getByText("Partners & Spouses")).toBeInTheDocument();
    expect(card("Thabo").getByText("former")).toBeInTheDocument();
    expect(card("Sipho").getByText("current")).toBeInTheDocument();
    expect(card("Dineo").getByText("adoptive")).toBeInTheDocument();
    expect(card("Dineo").getByText("oral_tradition")).toBeInTheDocument();
    expect(card("Dineo").getByText("Gogo told us")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Delete person/ })).not.toBeInTheDocument();
  });

  it("edits and removes only the chosen partnership, after saying people are kept", async () => {
    const { onEditConnection, onConnectionRemoved } = show({ canEdit: true, canDelete: true });
    fireEvent.click(card("Thabo").getByRole("button", { name: /^Edit link/ }));
    expect(onEditConnection).toHaveBeenCalledWith(expect.objectContaining({ id: "first-union" }));

    fireEvent.click(card("Thabo").getByRole("button", { name: /^Remove partnership/ }));
    const confirmation = within(await screen.findByRole("alertdialog"));
    expect(confirmation.getByText(/not any person/)).toBeInTheDocument();
    expect(deleted).not.toHaveBeenCalled();
    fireEvent.click(confirmation.getByRole("button", { name: "Confirm remove partnership" }));
    await waitFor(() => expect(onConnectionRemoved).toHaveBeenCalledOnce());
    expect(deleted.mock.calls).toEqual([["unions", "first-union"]]);
  });

  it("gives a Viewer the details without any way to change them", () => {
    show({ canEdit: false, canDelete: false });
    expect(card("Dineo").getByText("adoptive")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^(Edit|Remove|Delete)/ })).not.toBeInTheDocument();
  });

  it("rings or opens WhatsApp for someone living, even for a Viewer", () => {
    show({ canEdit: false, canDelete: false }, { phone_number: "071 370 4395" });
    expect(screen.getByRole("link", { name: "Call Lerato" })).toHaveAttribute(
      "href",
      "tel:+27713704395",
    );
    const chat = screen.getByRole("link", { name: /^WhatsApp Lerato/ });
    expect(chat).toHaveAttribute("href", "https://wa.me/27713704395");
    expect(chat).toHaveAttribute("target", "_blank");
    expect(chat).toHaveAttribute("rel", "noreferrer");
  });

  it("never shows the number of someone who has passed away", () => {
    show(
      { canEdit: true, canDelete: false },
      { phone_number: "071 370 4395", is_living: false, death_precision_code: "unknown" },
    );
    expect(screen.queryByText("071 370 4395")).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /^Call/ })).not.toBeInTheDocument();
  });
});
