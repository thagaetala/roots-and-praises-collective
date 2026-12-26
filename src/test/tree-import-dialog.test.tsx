import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { TreeImportDialog } from "@/components/tree-import-dialog";
import { TreeSection } from "@/components/workspace/tree-section";
import { permissionsFor } from "@/lib/heritage-permissions";
import type { FamilyWorkspace } from "@/hooks/use-family-workspace";
import type { Person } from "@/lib/heritage-data";
import { findReplacementBlockers, type ReplacementBlocker } from "@/lib/tree-import";

const rpc = vi.hoisted(() => vi.fn());
vi.mock("@/integrations/supabase/client", () => ({ supabase: { rpc } }));
const source =
  "0 HEAD\n1 SOUR MyHeritage\n0 @I1@ INDI\n1 NAME Gogo /Dube/\n1 _UID gogo-stable\n1 _MARNM Mokoena\n1 BIRT\n2 DATE ABT 1938\n2 PLAC Marble Hall\n1 DEAT\n2 DATE 2001\n1 BURI\n2 DATE 2 JAN 2001\n2 PLAC Family cemetery\n1 NOTE A family memory\n0 TRLR\n";
const existing = {
  id: "gogo",
  full_name: "Gogo Dube",
  surname: "Dube",
  gedcom_uid: "gogo-stable",
  birth_year: 1938,
} as Person;
function show(
  canReplace = true,
  people: Person[] = [existing],
  replacementBlockers: ReplacementBlocker[] = [],
) {
  const onSaved = vi.fn(),
    onClose = vi.fn();
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { mutations: { retry: false } } })}
    >
      <TreeImportDialog
        familyId="family"
        familyName="Dube"
        people={people}
        parentLinks={[]}
        canReplace={canReplace}
        replacementBlockers={replacementBlockers}
        onSaved={onSaved}
        onClose={onClose}
      />
    </QueryClientProvider>,
  );
  return { onSaved, onClose };
}
async function upload(size?: number) {
  const file = new File([source], "sample.ged");
  Object.defineProperty(file, "text", { value: async () => source });
  if (size) Object.defineProperty(file, "size", { value: size });
  fireEvent.change(screen.getByLabelText("Family tree file (.ged, .gedcom, .csv or .xlsx)"), {
    target: { files: [file] },
  });
  if (!size || size <= 15_000_000)
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Continue to preview" })).toBeEnabled(),
    );
}
async function preview() {
  await upload();
  fireEvent.click(screen.getByRole("button", { name: "Continue to preview" }));
}
const permission = () => screen.getByRole("checkbox", { name: /I reviewed these relatives/ });
beforeEach(() => {
  rpc.mockReset();
  rpc.mockResolvedValue({ data: { added: 0, reused: 1, parent_links: 0, unions: 0 }, error: null });
});
describe("guided tree import", () => {
  it("stops links that make someone their own ancestor, and never links two people to one relative", async () => {
    // A grandfather and grandson who share a name, neither with a birth year in the file.
    const text =
      "0 HEAD\n0 @I1@ INDI\n1 NAME Sipho /Dube/\n0 @I2@ INDI\n1 NAME Themba /Dube/\n0 @I3@ INDI\n1 NAME Sipho Neo /Dube/\n" +
      "0 @F1@ FAM\n1 HUSB @I1@\n1 CHIL @I2@\n0 @F2@ FAM\n1 HUSB @I2@\n1 CHIL @I3@\n0 TRLR\n";
    const saved = (id: string, full_name: string) =>
      ({ id, full_name, surname: "Dube", gedcom_uid: null, birth_year: null }) as Person;
    render(
      <QueryClientProvider client={new QueryClient()}>
        <TreeImportDialog
          familyId="family"
          familyName="Dube"
          people={[saved("neo", "Sipho Neo Dube"), saved("themba", "Themba Dube")]}
          parentLinks={[{ parent_person_id: "themba", child_person_id: "neo" }]}
          canReplace={false}
          replacementBlockers={[]}
          onSaved={vi.fn()}
          onClose={vi.fn()}
        />
      </QueryClientProvider>,
    );
    const file = new File([text], "names.ged");
    Object.defineProperty(file, "text", { value: async () => text });
    fireEvent.change(screen.getByLabelText("Family tree file (.ged, .gedcom, .csv or .xlsx)"), {
      target: { files: [file] },
    });
    await screen.findByText("names.ged · 3 relatives ready to review");
    fireEvent.click(screen.getByRole("button", { name: "Continue to preview" }));
    const grandfather = screen.getByLabelText("Sipho Dube · year unknown");
    const grandson = screen.getByLabelText("Sipho Neo Dube · year unknown");
    expect(screen.getByText("In your file: parent of Themba Dube")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Themba Dube · year unknown"), {
      target: { value: "themba" },
    });
    fireEvent.change(grandfather, { target: { value: "neo" } });
    fireEvent.click(permission());
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Sipho Dube in your file → Sipho Neo Dube in your tree",
    );
    expect(screen.getByRole("button", { name: "Continue to import" })).toBeDisabled();
    expect(grandson.querySelector('option[value="neo"]')).toBeDisabled();

    fireEvent.change(grandfather, { target: { value: "" } });
    fireEvent.change(grandson, { target: { value: "neo" } });
    fireEvent.click(permission());
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Continue to import" })).toBeEnabled();
  });
  it("requires reviewed permission and an explicit third-step save, and reports actual added counts", async () => {
    const { onSaved, onClose } = show();
    await preview();
    expect(screen.getByRole("heading", { name: "Step 2 — Preview & permission" })).toHaveFocus();
    expect(screen.getByText("Born: c. 1938")).toBeInTheDocument();
    expect(screen.getByText("Birthplace: Marble Hall")).toBeInTheDocument();
    expect(screen.getByText(/Skip already-imported _UID ·/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Continue to import" })).toBeDisabled();
    fireEvent.click(permission());
    fireEvent.click(screen.getByRole("button", { name: "Continue to import" }));
    expect(rpc).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Import into this family" }));
    await screen.findByText("Imported 0 relatives and 0 connections");
    expect(rpc).toHaveBeenCalledOnce();
    expect(onSaved).toHaveBeenCalledOnce();
    expect(onClose).not.toHaveBeenCalled();
    expect(rpc.mock.calls[0]?.[1]).toMatchObject({
      p_family_id: "family",
      p_replace_existing: false,
    });
    fireEvent.click(screen.getByRole("button", { name: "View family tree" }));
    expect(onClose).toHaveBeenCalledOnce();
  });
  it("enables Owner replacement only after the family name and permission are confirmed", async () => {
    show();
    await preview();
    const replace = screen.getByRole("checkbox", {
      name: "Replace current test tree with this import",
    });
    expect(replace).not.toBeChecked();
    fireEvent.click(replace);
    fireEvent.click(permission());
    expect(screen.getByRole("button", { name: "Continue to import" })).toBeDisabled();
    fireEvent.change(screen.getByLabelText("Type Dube to confirm replacement"), {
      target: { value: "Dube" },
    });
    fireEvent.click(permission());
    fireEvent.click(screen.getByRole("button", { name: "Continue to import" }));
    fireEvent.click(screen.getByRole("button", { name: "Replace family tree" }));
    await waitFor(() => expect(rpc).toHaveBeenCalledOnce());
    expect(rpc.mock.calls[0]?.[1]).toMatchObject({ p_replace_existing: true });
  });
  it("does not offer an Editor replacement", async () => {
    show(false);
    await preview();
    expect(
      screen.queryByRole("checkbox", { name: "Replace current test tree with this import" }),
    ).not.toBeInTheDocument();
  });
  it("accepts 15 MB and rejects larger files before reading", async () => {
    show();
    await upload(15_000_000);
    await upload(15_000_001);
    expect(screen.getByRole("alert")).toHaveTextContent("no larger than 15 MB");
    expect(screen.getByRole("button", { name: "Continue to preview" })).toBeDisabled();
  });
  it("reparses spreadsheet placeholders when switched off and resets consent", async () => {
    show();
    const file = new File(["row_id,full_name,father\nA,Ada,Missing Elder"], "family.csv");
    Object.defineProperty(file, "text", {
      value: async () => "row_id,full_name,father\nA,Ada,Missing Elder",
    });
    fireEvent.change(screen.getByLabelText("Family tree file (.ged, .gedcom, .csv or .xlsx)"), {
      target: { files: [file] },
    });
    await screen.findByText("family.csv · 2 relatives ready to review");
    const toggle = screen.getByRole("checkbox", { name: /Create placeholder relatives/ });
    expect(toggle).toBeChecked();
    fireEvent.click(screen.getByRole("button", { name: "Continue to preview" }));
    expect(screen.getByText("Placeholder relatives")).toBeInTheDocument();
    fireEvent.click(permission());
    fireEvent.click(screen.getByRole("button", { name: "Back to upload" }));
    fireEvent.click(screen.getByRole("checkbox", { name: /Create placeholder relatives/ }));
    await screen.findByText("family.csv · 1 relatives ready to review");
    fireEvent.click(screen.getByRole("button", { name: "Continue to preview" }));
    expect(permission()).not.toBeChecked();
    expect(screen.getByRole("button", { name: "Continue to import" })).toBeDisabled();
  });
  it("says who blocks a replacement before anything is saved, and offers only adding", async () => {
    const person = (id: string, more: Partial<Person> = {}) =>
      ({
        id,
        full_name: id,
        clans: [],
        cultures: [],
        avatar_storage_path: null,
        ...more,
      }) as Person;
    const nothing = { media: [], histories: [], events: [], poetry: [] };
    expect(findReplacementBlockers({ people: [person("Ada")], ...nothing })).toEqual([]);
    const blockers = findReplacementBlockers({
      people: [
        person("Ada", { cultures: [{ affiliation_label: "Bapedi", language_code: null }] }),
        person("Ben"),
        person("Carol"),
      ],
      ...nothing,
      histories: [{ person_ids: [], storyteller_person_id: "Ben" }],
    });
    show(true, [existing], blockers);
    await preview();
    const notice = screen.getByRole("region", { name: "Replacing this tree" });
    expect(notice).toHaveTextContent("Clan or cultural details: Ada");
    expect(notice).toHaveTextContent("Told or mentioned in recordings: Ben");
    expect(notice).not.toHaveTextContent("Carol");
    expect(screen.queryByRole("checkbox", { name: /Replace current/ })).not.toBeInTheDocument();
    fireEvent.click(permission());
    fireEvent.click(screen.getByRole("button", { name: "Continue to import" }));
    fireEvent.click(screen.getByRole("button", { name: "Import into this family" }));
    await waitFor(() => expect(rpc).toHaveBeenCalledOnce());
    expect(rpc.mock.calls[0]?.[1]).toMatchObject({ p_replace_existing: false });
  });
  it("keeps a failed import open for retry without claiming success", async () => {
    rpc.mockResolvedValueOnce({
      data: null,
      // The shape the database client really returns: a plain object, not an Error.
      error: { code: "23514", message: "This tree has linked memories or identities." },
    });
    const { onSaved } = show();
    await preview();
    fireEvent.click(permission());
    fireEvent.click(screen.getByRole("button", { name: "Continue to import" }));
    fireEvent.click(screen.getByRole("button", { name: "Import into this family" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "This tree has linked memories or identities. Nothing was imported.",
    );
    expect(onSaved).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Import into this family" }));
    await screen.findByText("Imported 0 relatives and 0 connections");
  });
});
describe("tree import access", () => {
  it.each(["owner", "editor", "viewer"] as const)(
    "shows the tree entry only to an editing role: %s",
    (role) => {
      const onOpen = vi.fn();
      render(
        <TreeSection
          data={{ people: [], parentLinks: [], unions: [] } as unknown as FamilyWorkspace}
          permissions={permissionsFor(role)}
          personSearch={undefined}
          personId={undefined}
          chosenView="focus"
          focusId={undefined}
          onPersonSearchChange={vi.fn()}
          onOpenPerson={vi.fn()}
          onTreeChange={vi.fn()}
          onOpen={onOpen}
        />,
      );
      if (role === "viewer")
        expect(screen.queryByRole("button", { name: "Import tree" })).not.toBeInTheDocument();
      else {
        fireEvent.click(screen.getByRole("button", { name: "Import tree" }));
        expect(onOpen).toHaveBeenCalledWith({ mode: "import-tree" });
      }
    },
  );
});
