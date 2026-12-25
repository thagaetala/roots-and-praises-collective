export type FamilyRole = "owner" | "editor" | "viewer";

export function permissionsFor(role: FamilyRole) {
  return {
    canRead: true,
    canEdit: role === "owner" || role === "editor",
    canManageCollaborators: role === "owner",
    canDelete: role === "owner",
  };
}

export type FamilyPermissions = ReturnType<typeof permissionsFor>;
