import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));
vi.mock("@/hooks/use-heritage-lookups", async (load) => ({
  ...(await load<typeof import("@/hooks/use-heritage-lookups")>()),
  useHeritageLookups: () => ({}),
}));
import { TreeSection } from "@/components/workspace/tree-section";
import type { FamilyWorkspace } from "@/hooks/use-family-workspace";
import { permissionsFor } from "@/lib/heritage-permissions";

describe("tree export access", () => {
  it.each(["owner", "editor", "viewer"] as const)(
    "offers the export only to Owners: %s",
    (role) => {
      const onOpen = vi.fn();
      const people = [{ id: "gogo", full_name: "Gogo", clans: [], cultures: [] }];
      render(
        <TreeSection
          data={
            { people, parentLinks: [], unions: [], personPhotos: {} } as unknown as FamilyWorkspace
          }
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
      const button = screen.queryByRole("button", { name: "Export tree" });
      if (role !== "owner") return expect(button).toBeNull();
      fireEvent.click(screen.getByRole("button", { name: "Export tree" }));
      expect(onOpen).toHaveBeenCalledWith({ mode: "export-tree" });
    },
  );
});
