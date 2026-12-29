import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { MergePersonDialog } from "@/components/merge-person-dialog";
import type { FamilyWorkspace } from "@/hooks/use-family-workspace";
const rpc = vi.hoisted(() => vi.fn());
const upsert = vi.hoisted(() => vi.fn());
vi.mock("@/integrations/supabase/client", () => ({ supabase: { rpc, from: () => ({ upsert }) } }));
vi.mock("@/components/person-portrait", () => ({ PersonPortrait: () => null }));
const first = {
  id: "a",
  family_id: "f",
  full_name: "Lerato Dube",
  surname: "Dube",
  maiden_surname: "",
  married_surname: "",
  gender: "female",
  birth_year: null,
  birth_month: null,
  birth_day: null,
  birth_precision_code: "unknown",
  death_year: null,
  death_month: null,
  death_day: null,
  death_precision_code: "unknown",
  is_living: true,
  biography: "First story",
  clans: [],
  cultures: [],
  minor_override: null,
  country_code: "ZA",
  birth_place: "",
  resting_place: "",
  praise_name: "",
  avatar_storage_path: null,
  gedcom_uid: null,
};
const second = {
  ...first,
  id: "b",
  full_name: "Lerato Jane Dube",
  birth_year: 1977,
  birth_precision_code: "circa",
  biography: "Second story",
};
const data = {
  family: { id: "f" },
  role: "owner",
  people: [first, second],
  duplicateDismissals: [],
  relationships: [],
  parentLinks: [],
  unions: [],
  media: [],
  histories: [],
  poetry: [],
  events: [],
} as unknown as FamilyWorkspace;
const show = (role: "owner" | "editor" | "viewer" = "owner") => {
  const saved = vi.fn();
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { mutations: { retry: false } } })}
    >
      <MergePersonDialog
        data={{ ...data, role }}
        firstId="a"
        secondId="b"
        onSaved={saved}
        userId="owner"
        onClose={saved}
      />
    </QueryClientProvider>,
  );
  return saved;
};
beforeEach(() => {
  rpc.mockResolvedValue({ data: "a", error: null });
  upsert.mockReturnValue({
    select: () =>
      Promise.resolve({
        data: [{ id: "decision", person_a_id: "a", person_b_id: "b" }],
        error: null,
      }),
  });
});
describe("explicit Owner merge", () => {
  it("combines stories, defaults to recorded dates and waits for confirmation", async () => {
    const saved = show();
    expect(screen.getByLabelText("Combined biography")).toHaveValue("First story\n\nSecond story");
    expect(
      screen.getByRole("radio", { name: "Birth date / year: Duplicate record" }),
    ).toBeChecked();
    const submit = screen.getByRole("button", { name: "Merge these two records" });
    expect(submit).toBeDisabled();
    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.click(submit);
    await waitFor(() => expect(saved).toHaveBeenCalledWith("a"));
    expect(rpc).toHaveBeenCalledWith(
      "merge_duplicate_person",
      expect.objectContaining({
        p_family_id: "f",
        p_keep_person_id: "a",
        p_remove_person_id: "b",
        p_merged_fields: expect.objectContaining({
          birth_year: 1977,
          birth_precision_code: "circa",
          biography: "First story\n\nSecond story",
        }),
      }),
    );
  });
  it("clears confirmation after a field change or swap", () => {
    show();
    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.click(screen.getByRole("radio", { name: "Full name: Duplicate record" }));
    expect(screen.getByRole("checkbox")).not.toBeChecked();
    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.click(screen.getByRole("button", { name: "Swap who to keep" }));
    expect(screen.getByRole("checkbox")).not.toBeChecked();
    expect(screen.getByLabelText("Duplicate record")).toHaveValue("a");
  });
  it("keeps a rejected merge open and shows its reason", async () => {
    rpc.mockResolvedValueOnce({
      data: null,
      error: { code: "23514", message: "One is an ancestor of the other." },
    });
    show();
    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.click(screen.getByRole("button", { name: "Merge these two records" }));
    await waitFor(() =>
      expect(screen.getByRole("alert")).toHaveTextContent(
        "One is an ancestor of the other. Nothing was merged.",
      ),
    );
    expect(screen.getByLabelText("Combined biography")).toHaveValue("First story\n\nSecond story");
  });
  it.each(["editor", "viewer"] as const)("renders no merge controls for %s", (role) => {
    show(role);
    expect(screen.queryByRole("button", { name: "Merge these two records" })).toBeNull();
  });
});

it("saves a canonical dismissal without merging or requiring merge confirmation", async () => {
  const close = show();
  fireEvent.click(screen.getByRole("button", { name: "Swap who to keep" }));
  fireEvent.click(screen.getByRole("button", { name: "Not duplicates (keep both)" }));
  await waitFor(() => expect(close).toHaveBeenCalled());
  expect(upsert).toHaveBeenCalledWith(
    { family_id: "f", person_a_id: "a", person_b_id: "b", dismissed_by: "owner" },
    { onConflict: "family_id,person_a_id,person_b_id", ignoreDuplicates: true },
  );
});
