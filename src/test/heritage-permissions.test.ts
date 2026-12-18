import { describe, expect, it } from "vitest";
import { permissionsFor } from "@/lib/heritage-permissions";

describe("family collaborator permissions", () => {
  it("lets Owners read, edit, invite, and manage family records", () => {
    expect(permissionsFor("owner")).toEqual({
      canRead: true,
      canEdit: true,
      canManageCollaborators: true,
      canDelete: true,
    });
  });

  it("lets Editors read and update family records without managing collaborators", () => {
    expect(permissionsFor("editor")).toEqual({
      canRead: true,
      canEdit: true,
      canManageCollaborators: false,
      canDelete: false,
    });
  });

  it("keeps Viewers read-only", () => {
    expect(permissionsFor("viewer")).toEqual({
      canRead: true,
      canEdit: false,
      canManageCollaborators: false,
      canDelete: false,
    });
  });
});
