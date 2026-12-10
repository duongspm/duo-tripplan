export const ROLES = Object.freeze({
  OWNER: "owner",
  EDITOR: "editor",
  VIEWER: "viewer"
});

export function normalizeRole(role) {
  const r = String(role || "").toLowerCase();
  return r === ROLES.OWNER || r === ROLES.EDITOR || r === ROLES.VIEWER ? r : ROLES.VIEWER;
}

export function getUserTripRole(trip, authUser, simRole = "owner") {
  const simulated = normalizeRole(simRole);
  if (!authUser?.uid) return simulated;
  if (trip?.ownerId === authUser.uid) return ROLES.OWNER;
  const mapped = trip?.membersMap?.[authUser.uid];
  return mapped ? normalizeRole(mapped) : simulated;
}

export function getPermissions(role) {
  const r = normalizeRole(role);
  const isOwner = r === ROLES.OWNER;
  const isEditorOrOwner = r === ROLES.OWNER || r === ROLES.EDITOR;
  return {
    role: r,
    canManageMembers: isOwner,
    canChangeVisibility: isOwner,
    canArchiveTrip: isOwner,
    canDeleteTrip: isOwner,
    canEditTripMeta: isEditorOrOwner,
    canEditItinerary: isEditorOrOwner,
    canEditBudget: isEditorOrOwner,
    canEditChecklist: isEditorOrOwner,
    canUploadCover: isEditorOrOwner,
    canVoteOrComment: true
  };
}
