import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { GatheringsSection } from "@/components/gatherings-section";
import { OverviewSection } from "@/components/workspace/overview-section";
import type { FamilyWorkspace } from "@/hooks/use-family-workspace";
import type { Contribution, Gathering, GatheringTab } from "@/lib/gatherings";
import { permissionsFor, type FamilyRole } from "@/lib/heritage-permissions";

const saved = vi.hoisted(() => vi.fn());
vi.mock("@/integrations/supabase/client", () => {
  const answer = (table: string, action: string) => (row: object, id?: string) => {
    saved(table, action, row, id);
    return {
      select: () => ({
        single: () => Promise.resolve({ data: { id: "new", guest_count: 1, ...row }, error: null }),
      }),
    };
  };
  return {
    supabase: {
      from: (table: string) => ({
        insert: (row: object) => answer(table, "insert")(row),
        update: (row: object) => ({
          eq: (_column: string, id: string) => answer(table, "update")(row, id),
        }),
      }),
    },
  };
});

const gathering = {
  id: "g",
  family_id: "family",
  title: "Are Tsebaneng 2099",
  theme_or_motto: "",
  description: "",
  programme: "Opening prayer",
  start_date: "2099-12-26",
  end_date: null,
  start_time: "09:00",
  venue_name: "The homestead",
  venue_address: "",
  host_family_label: "Sample Household",
  host_person_id: null,
  host_user_id: "host",
  contribution_target_amount: 2000,
  payment_instructions: "Sample bank details",
  show_individual_amounts: true,
  status: "upcoming",
  album_id: null,
} as unknown as Gathering;
const pledge = {
  id: "pledge",
  gathering_id: "g",
  contributor_user_id: "viewer",
  contributor_name: "Naledi",
  contribution_kind: "financial",
  item_title: "",
  amount: 500,
  payment_method: "EFT",
  reference_note: "",
  status: "paid_pending_confirmation",
  confirmed_by: null,
  confirmed_at: null,
} as unknown as Contribution;

const show = (
  userId: string,
  role: FamilyRole,
  tab: GatheringTab,
  change: Partial<FamilyWorkspace> = {},
) => {
  const data = {
    family: { id: "family" },
    role,
    myPersonId: null,
    people: [],
    roles: [],
    memberProfiles: [],
    gatherings: [gathering],
    rsvps: [],
    contributions: [pledge],
    ...change,
  } as unknown as FamilyWorkspace;
  render(
    <QueryClientProvider client={new QueryClient()}>
      <GatheringsSection
        data={data}
        permissions={permissionsFor(role)}
        userId={userId}
        displayName="Naledi"
        gatheringId="g"
        tab={tab}
        onGatheringChange={vi.fn()}
        onAlbumChange={vi.fn()}
        onOpen={vi.fn()}
        onOpenPerson={vi.fn()}
      />
    </QueryClientProvider>,
  );
};
const confirmButton = () => screen.queryByRole("button", { name: /^Confirm received/ });

beforeEach(() => vi.clearAllMocks());

describe("Are Tsebaneng for each relative", () => {
  it("saves a Viewer's answer in one tap, as their own", async () => {
    show("viewer", "viewer", "rsvps");
    fireEvent.click(screen.getByRole("button", { name: "Attending" }));
    await waitFor(() =>
      expect(saved).toHaveBeenCalledWith(
        "gathering_rsvps",
        "insert",
        expect.objectContaining({ user_id: "viewer", rsvp_status: "attending", guest_count: 1 }),
        undefined,
      ),
    );
    expect(screen.queryByRole("button", { name: /Record an answer/ })).not.toBeInTheDocument();
  });

  it("never offers a Viewer to confirm a contribution or edit the gathering", () => {
    show("viewer", "viewer", "contributions");
    expect(screen.getByRole("button", { name: /Pledge contribution or task/ })).toBeVisible();
    expect(confirmButton()).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Edit gathering/ })).not.toBeInTheDocument();
  });

  it.each([
    ["an Owner", "owner", "owner"],
    ["an Editor", "editor", "editor"],
    ["the host", "host", "viewer"],
  ] as const)("lets %s confirm it in one tap", async (_who, userId, role) => {
    show(userId, role, "contributions");
    fireEvent.click(confirmButton() as HTMLElement);
    await waitFor(() =>
      expect(saved).toHaveBeenCalledWith(
        "gathering_contributions",
        "update",
        { status: "confirmed" },
        "pledge",
      ),
    );
  });

  it("doesn't let a Viewer who hosts confirm their own contribution", () => {
    show("host", "viewer", "contributions", {
      contributions: [{ ...pledge, contributor_user_id: "host" }],
    });
    expect(confirmButton()).not.toBeInTheDocument();
  });

  it("shows other relatives “Paid ✓” when the family hides amounts, and organisers the amount", () => {
    const hidden = { gatherings: [{ ...gathering, show_individual_amounts: false }] };
    show("other", "viewer", "contributions", hidden);
    const list = () => within(screen.getByRole("region", { name: "Financial contributions" }));
    expect(list().getByText("Paid ✓")).toBeVisible();
    expect(list().queryByText(/500/)).not.toBeInTheDocument();
    cleanup();
    show("host", "viewer", "contributions", hidden);
    expect(list().getByText(/R.500/)).toBeVisible();
  });

  it("closes answers once the gathering is over", () => {
    show("viewer", "viewer", "rsvps", {
      gatherings: [{ ...gathering, start_date: "2020-12-26" }],
    });
    expect(screen.queryByRole("button", { name: "Attending" })).not.toBeInTheDocument();
  });
});

describe("the next gathering on Our home", () => {
  const home = (gatherings: Gathering[]) => {
    const onOpenGathering = vi.fn();
    render(
      <OverviewSection
        data={
          {
            family: { id: "family", surname: "Sample", motto: "", description: "" },
            people: [],
            roles: [],
            parentLinks: [],
            unions: [],
            relationships: [],
            clans: [],
            poetry: [],
            media: [],
            histories: [],
            events: [],
            stories: [],
            gatherings,
          } as unknown as FamilyWorkspace
        }
        permissions={permissionsFor("viewer")}
        displayName="Naledi"
        onSectionChange={vi.fn()}
        onOpenGathering={onOpenGathering}
        onOpen={vi.fn()}
      />,
    );
    return onOpenGathering;
  };
  it("shows the date, venue and host, and opens it", () => {
    const onOpenGathering = home([gathering]);
    const card = within(screen.getByRole("region", { name: "Are Tsebaneng 2099" }));
    expect(card.getByText(/26 Dec 2099 · 09:00/)).toBeVisible();
    expect(card.getByText("The homestead")).toBeVisible();
    expect(card.getByText("Hosted by Sample Household")).toBeVisible();
    fireEvent.click(card.getByRole("button", { name: /View gathering & RSVP/ }));
    expect(onOpenGathering).toHaveBeenCalledWith("g");
  });
  it("stays away when nothing is coming up", () => {
    home([{ ...gathering, status: "completed" }]);
    expect(screen.queryByText("Next Are Tsebaneng")).not.toBeInTheDocument();
  });
});
