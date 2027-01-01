import { beforeEach, expect, it, vi } from "vitest";
import { acceptFamilyInvite } from "@/lib/family-invites.functions";

const notifyOwner = vi.hoisted(() => vi.fn(() => Promise.resolve({ sent: true, id: "1" })));
vi.mock("@lovable.dev/email-js", () => ({ notifyOwner }));
vi.mock("@/integrations/supabase/auth-middleware", () => ({ requireSupabaseAuth: {} }));
// Leaves only the handler, called with the signed-in person's own database access.
vi.mock("@tanstack/react-start", () => ({
  createServerFn: () => {
    const chain = {
      middleware: () => chain,
      inputValidator: () => chain,
      handler: (run: unknown) => run,
    };
    return chain;
  },
}));

const accept = (answer: object) =>
  acceptFamilyInvite({
    data: { token: "t" },
    context: { supabase: { rpc: () => Promise.resolve(answer) } },
  } as never);

beforeEach(() => notifyOwner.mockClear());

it("emails the owner once when an invitation is accepted", async () => {
  const family = { family_id: "family-1", role: "editor" };
  expect(await accept({ data: [family], error: null })).toEqual({
    familyId: "family-1",
    problem: null,
  });
  expect(notifyOwner).toHaveBeenCalledTimes(1);
  expect(notifyOwner).toHaveBeenCalledWith(
    expect.objectContaining({
      text: expect.stringContaining(
        "https://setlogo.thagaetala.co.za/app?family=family-1&section=relatives",
      ),
    }),
    expect.anything(),
  );
});

it.each([
  ["This invitation was created for a different email address", "different_email"],
  ["This invitation is invalid, expired, or already used", "not_usable"],
])("sends nothing when the invitation is refused: %s", async (message, problem) => {
  expect(await accept({ data: null, error: { message } })).toEqual({ familyId: null, problem });
  expect(notifyOwner).not.toHaveBeenCalled();
});
