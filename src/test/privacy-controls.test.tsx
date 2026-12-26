import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { GuardedAction } from "@/components/privacy-controls";
import { RelativesSection } from "@/components/workspace/relatives-section";
import type { FamilyWorkspace } from "@/hooks/use-family-workspace";
import { permissionsFor } from "@/lib/heritage-permissions";
const history = vi.hoisted(() => vi.fn());
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@/lib/family-privacy.functions", () => ({
  deleteFamilySpace: vi.fn(),
  deleteMyAccount: vi.fn(),
}));
vi.mock("@/lib/family-archive", () => ({
  prepareFamilyArchive: vi.fn(),
  downloadFamilyArchive: vi.fn(),
}));
vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));
vi.mock("@/hooks/use-family-workspace", () => ({
  useFamilyHistory: history,
  useFamilyUpdates: () => ({ refresh: vi.fn(), update: vi.fn() }),
}));
const wrap = (node: React.ReactNode) =>
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { mutations: { retry: false } } })}
    >
      {node}
    </QueryClientProvider>,
  );
beforeEach(() => {
  vi.clearAllMocks();
  history.mockReturnValue({ data: { changes: [] }, isPending: false });
});
describe("privacy controls", () => {
  it.each(["owner", "editor", "viewer"] as const)(
    "exposes activity, archive and deletion only for Owners, not %s",
    (role) => {
      const data = {
        family: { id: "family", surname: "Test" },
        roles: [],
        memberProfiles: [],
        invites: [],
      } as unknown as FamilyWorkspace;
      wrap(
        <RelativesSection
          data={data}
          permissions={permissionsFor(role)}
          userId="me"
          onOpen={vi.fn()}
          onFamilyDeleted={vi.fn()}
        />,
      );
      expect(screen.queryByText("Recent family activity") !== null).toBe(role === "owner");
      expect(screen.queryByRole("button", { name: "Prepare family archive (JSON)" }) !== null).toBe(
        role === "owner",
      );
      expect(screen.queryByRole("button", { name: "Delete family space" }) !== null).toBe(
        role === "owner",
      );
      expect(history).toHaveBeenCalledTimes(role === "owner" ? 1 : 0);
    },
  );
  it("requires the exact confirmation and keeps a failed action open", async () => {
    const action = vi.fn().mockRejectedValue(new Error("Only Owner"));
    const done = vi.fn();
    wrap(
      <GuardedAction
        label="Delete family space"
        title="Delete?"
        description="Permanent"
        phrase="Test family"
        action={action}
        onDone={done}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Delete family space" }));
    const dialog = screen.getByRole("alertdialog");
    const button = dialog.querySelector("button.bg-destructive") as HTMLButtonElement;
    expect(button).toBeDisabled();
    fireEvent.change(screen.getByLabelText("Type Test family to confirm"), {
      target: { value: "test family" },
    });
    expect(button).toBeDisabled();
    fireEvent.change(screen.getByLabelText("Type Test family to confirm"), {
      target: { value: "Test family" },
    });
    expect(button).toBeEnabled();
    fireEvent.click(button);
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("Only Owner"));
    expect(done).not.toHaveBeenCalled();
    expect(screen.getByRole("alertdialog")).toBeVisible();
  });
});
