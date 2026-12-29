import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { CollaboratorPersonForm, MyPlace } from "@/components/my-place";
import { InviteForm } from "@/components/workspace-forms";
import { TreeSection } from "@/components/workspace/tree-section";
import type { FamilyWorkspace } from "@/hooks/use-family-workspace";
import { permissionsFor } from "@/lib/heritage-permissions";
import type { Person } from "@/lib/heritage-data";

const rpc = vi.hoisted(() => vi.fn());
const saved = vi.hoisted(() => vi.fn());
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    rpc,
    from: (table: string) => ({
      insert: (row: unknown) => ({
        select: () => ({
          single: () => {
            saved(table, row);
            return Promise.resolve({ data: { token: "token" }, error: null });
          },
        }),
      }),
      update: (row: unknown) => ({
        eq: (_column: string, id: string) => ({
          select: () => {
            saved(table, row, id);
            return Promise.resolve({ data: [row], error: null });
          },
        }),
      }),
    }),
  },
}));
vi.mock("@/hooks/use-heritage-lookups", async (load) => ({
  ...(await load<typeof import("@/hooks/use-heritage-lookups")>()),
  useHeritageLookups: () => ({ data: undefined }),
}));

const person = (id: string, full_name: string, is_living = true) =>
  ({
    id,
    full_name,
    surname: "Dube",
    maiden_surname: "",
    married_surname: "",
    family_id: "family",
    gender: "",
    biography: "",
    birth_place: "",
    birth_year: null,
    death_year: null,
    is_living,
    avatar_storage_path: null,
    clans: [],
    cultures: [],
  }) as unknown as Person;
const people = [
  person("sipho", "Sipho"),
  person("thandi", "Thandi"),
  person("lerato", "Lerato"),
  person("gogo", "Gogo", false),
];
const [sipho, thandi, lerato, gogo] = people as [Person, Person, Person, Person];
const member = (user_id: string, role: string, person_id: string | null) =>
  ({
    id: `${user_id}-role`,
    user_id,
    role,
    person_id,
    profiles: { display_name: user_id },
  }) as unknown as FamilyWorkspace["roles"][number];
const workspace = (roles: FamilyWorkspace["roles"], userId = "me") =>
  ({
    family: { id: "family" },
    people,
    roles,
    myPersonId: roles.find((item) => item.user_id === userId)?.person_id ?? null,
    parentLinks: [{ parent_person_id: "thandi", child_person_id: "lerato" }],
    unions: [],
    relationships: [],
    duplicateDismissals: [],
    personPhotos: {},
  }) as unknown as FamilyWorkspace;
const show = (node: React.ReactNode) =>
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { mutations: { retry: false } } })}
    >
      {node}
    </QueryClientProvider>,
  );

beforeEach(() => {
  vi.clearAllMocks();
  rpc.mockResolvedValue({ error: null });
});

describe("saying who you are on the tree", () => {
  const place = (who: Person, roles: FamilyWorkspace["roles"]) => {
    const handlers = { onChanged: vi.fn(), onStale: vi.fn() };
    show(<MyPlace person={who} roles={roles} userId="me" {...handlers} />);
    return handlers;
  };
  it.each(["owner", "editor", "viewer"])("lets an %s claim an unclaimed person", async (role) => {
    const { onChanged } = place(sipho, [member("me", role, null)]);
    fireEvent.click(screen.getByRole("button", { name: "This is me" }));
    await waitFor(() => expect(onChanged).toHaveBeenCalledWith("sipho"));
    expect(rpc).toHaveBeenCalledWith("set_my_family_person", {
      p_family_id: "family",
      p_person_id: "sipho",
    });
  });
  it("offers to unlink your own person, and to switch to another", async () => {
    const { onChanged } = place(sipho, [member("me", "viewer", "sipho")]);
    expect(screen.queryByRole("button", { name: "This is me" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Unlink from my account" }));
    await waitFor(() => expect(onChanged).toHaveBeenCalledWith(null));
    place(thandi, [member("me", "viewer", "sipho")]);
    expect(screen.getByRole("button", { name: "This is me" })).toBeInTheDocument();
  });
  it("never offers someone else's person, or a relative who has passed away", () => {
    place(sipho, [member("me", "viewer", null), member("Neo", "owner", "sipho")]);
    expect(screen.getByText("Linked to Neo’s account")).toBeInTheDocument();
    place(gogo, [member("me", "viewer", null)]);
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });
  it("reads the list again when someone else claimed the person first", async () => {
    rpc.mockResolvedValue({ error: { code: "23505", message: "taken" } });
    const { onChanged, onStale } = place(sipho, [member("me", "viewer", null)]);
    fireEvent.click(screen.getByRole("button", { name: "This is me" }));
    await waitFor(() => expect(onStale).toHaveBeenCalled());
    expect(onChanged).not.toHaveBeenCalled();
  });
});

describe("an Owner choosing for others", () => {
  const roles = [member("me", "owner", "sipho"), member("Neo", "viewer", null)];
  const offered = () =>
    screen.getAllByRole("listitem").map((item) => within(item).getByRole("button").textContent);
  it("offers only living, unclaimed people on an invitation and saves the choice", async () => {
    const onCreated = vi.fn();
    show(<InviteForm data={workspace(roles)} userId="me" onCreated={onCreated} />);
    expect(offered()).toEqual([
      expect.stringContaining("Lerato"),
      expect.stringContaining("Thandi"),
    ]);
    fireEvent.click(screen.getByRole("button", { name: /^Lerato Dube/ }));
    fireEvent.click(screen.getByRole("button", { name: "Create invitation link" }));
    await waitFor(() => expect(onCreated.mock.calls[0]?.[0]).toBe("token"));
    expect(saved).toHaveBeenCalledWith(
      "family_invites",
      expect.objectContaining({ family_id: "family", person_id: "lerato", role: "viewer" }),
    );
  });
  it("still creates an invitation without choosing anyone", async () => {
    const onCreated = vi.fn();
    show(<InviteForm data={workspace(roles)} userId="me" onCreated={onCreated} />);
    fireEvent.click(screen.getByRole("button", { name: "Create invitation link" }));
    await waitFor(() => expect(onCreated).toHaveBeenCalled());
    expect(saved).toHaveBeenCalledWith(
      "family_invites",
      expect.objectContaining({ person_id: null }),
    );
  });
  it("changes only the chosen collaborator's link", async () => {
    const onSaved = vi.fn();
    show(
      <CollaboratorPersonForm
        data={workspace(roles)}
        member={roles[1]!}
        userId="me"
        onSaved={onSaved}
        onStale={vi.fn()}
      />,
    );
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: /^Thandi Dube/ }));
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(onSaved.mock.calls[0]?.[0]).toBe("thandi"));
    expect(saved).toHaveBeenCalledWith("family_roles", { person_id: "thandi" }, "Neo-role");
    expect(rpc).not.toHaveBeenCalled();
  });
});

describe("where the tree opens", () => {
  const tree = (myPersonId: string | null, focusId?: string) => {
    const onTreeChange = vi.fn();
    show(
      <TreeSection
        data={workspace([member("me", "viewer", myPersonId)])}
        permissions={permissionsFor("viewer")}
        personSearch={undefined}
        personId={undefined}
        chosenView="focus"
        focusId={focusId}
        onPersonSearchChange={vi.fn()}
        onOpenPerson={vi.fn()}
        onTreeChange={onTreeChange}
        onOpen={vi.fn()}
      />,
    );
    return onTreeChange;
  };
  const selected = () => within(screen.getByRole("region", { name: "Selected person" }));
  it("opens on your own card with a You badge", () => {
    tree("sipho");
    expect(selected().getByRole("heading", { name: "Sipho Dube" })).toBeInTheDocument();
    expect(selected().getByText("You")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Centre on me" })).not.toBeInTheDocument();
  });
  it("stays on the person you went to, marks you among relatives, and offers the way back", () => {
    const onTreeChange = tree("thandi", lerato.id);
    expect(selected().getByRole("heading", { name: "Lerato Dube" })).toBeInTheDocument();
    expect(selected().queryByText("You")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Parent.*You.*Thandi/ })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Centre on me" }));
    expect(onTreeChange).toHaveBeenCalledWith({ focus: "thandi" });
  });
  it("shows no badge or centring before you have said who you are", () => {
    tree(null);
    expect(screen.queryByText("You")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Centre on me" })).not.toBeInTheDocument();
  });
});
