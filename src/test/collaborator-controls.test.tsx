import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactElement } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { CollaboratorControls, RevokeInviteButton } from "@/components/collaborator-controls";

const backend = vi.hoisted(() => ({ write: vi.fn(), result: vi.fn() }));

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/integrations/supabase/client", () => {
  const filters = (table: string, action: string, values?: unknown) => {
    const query = {
      eq: () => query,
      is: () => query,
      select: () => {
        backend.write(table, action, values);
        return backend.result() as unknown;
      },
    };
    return query;
  };
  return {
    supabase: {
      from: (table: string) => ({
        update: (values: unknown) => filters(table, "update", values),
        delete: () => filters(table, "delete"),
      }),
    },
  };
});

const show = (ui: ReactElement) =>
  render(<QueryClientProvider client={new QueryClient()}>{ui}</QueryClientProvider>);

beforeEach(() => {
  vi.resetAllMocks();
});

describe("managing a collaborator", () => {
  const manage = () => {
    const calls = { onRoleChanged: vi.fn(), onRemoved: vi.fn(), onStale: vi.fn() };
    show(
      <CollaboratorControls
        member={{
          id: "role",
          family_id: "family",
          user_id: "relative",
          role: "editor",
          person_id: null,
          created_at: "2026-12-24T00:00:00Z",
        }}
        name="Lerato"
        {...calls}
      />,
    );
    return calls;
  };

  it("changes an Editor to a Viewer", async () => {
    backend.result.mockResolvedValue({ data: [{ role: "viewer" }], error: null });
    const calls = manage();
    fireEvent.change(screen.getByLabelText("Role for Lerato"), { target: { value: "viewer" } });
    await waitFor(() => expect(calls.onRoleChanged).toHaveBeenCalledWith("viewer"));
    expect(backend.write).toHaveBeenCalledWith("family_roles", "update", { role: "viewer" });
  });

  it("does not report a role change the access rules refused", async () => {
    backend.result.mockResolvedValue({ data: [], error: null });
    const calls = manage();
    fireEvent.change(screen.getByLabelText("Role for Lerato"), { target: { value: "viewer" } });
    await waitFor(() => expect(calls.onStale).toHaveBeenCalledOnce());
    expect(calls.onRoleChanged).not.toHaveBeenCalled();
  });

  it("removes a relative only after confirming, and says their account is kept", async () => {
    backend.result.mockResolvedValue({ data: [{ id: "role" }], error: null });
    const calls = manage();
    fireEvent.click(screen.getByRole("button", { name: "Remove Lerato" }));
    expect(screen.getByRole("alertdialog")).toHaveTextContent("account is not deleted");
    expect(backend.write).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Remove from family" }));
    await waitFor(() => expect(calls.onRemoved).toHaveBeenCalledOnce());
    expect(backend.write).toHaveBeenCalledWith("family_roles", "delete", undefined);
  });
});

describe("revoking an invitation", () => {
  const revoke = async () => {
    const calls = { onRevoked: vi.fn(), onStale: vi.fn() };
    show(
      <RevokeInviteButton
        invite={{
          id: "invite",
          family_id: "family",
          token: "token",
          invited_email: "lerato@example.com",
          role: "viewer",
          person_id: null,
          created_by: "owner",
          expires_at: "2027-01-07T00:00:00Z",
          accepted_at: null,
          accepted_by: null,
          created_at: "2026-12-24T00:00:00Z",
        }}
        {...calls}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: /^Revoke invitation for/ }));
    expect(backend.write).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Revoke invitation" }));
    await waitFor(() => expect(backend.write).toHaveBeenCalledOnce());
    return calls;
  };

  it("removes the invitation once confirmed", async () => {
    backend.result.mockResolvedValue({ data: [{ id: "invite" }], error: null });
    const calls = await revoke();
    await waitFor(() => expect(calls.onRevoked).toHaveBeenCalledOnce());
  });

  it("does not claim to revoke an invitation that was just accepted", async () => {
    backend.result.mockResolvedValue({ data: [], error: null });
    const calls = await revoke();
    await waitFor(() => expect(calls.onStale).toHaveBeenCalledOnce());
    expect(calls.onRevoked).not.toHaveBeenCalled();
  });

  it("keeps the confirmation open with an error when revoking fails", async () => {
    backend.result.mockResolvedValue({ data: null, error: { message: "offline" } });
    const calls = await revoke();
    expect(await screen.findByRole("alert")).toHaveTextContent("The link may still work");
    expect(calls.onRevoked).not.toHaveBeenCalled();
  });
});
