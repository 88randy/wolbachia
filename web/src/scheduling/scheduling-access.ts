import type { Me } from "../session/me";
import type { SessionIdentity } from "../session/org-scoped-query";

function hasScope(dimension: Me["scope"]["centers"]): boolean {
  return dimension.mode === "all" || (dimension.mode === "selected" && dimension.ids.length > 0);
}

/** An action code never expands an explicit empty center or quadrant grant. */
export function hasSchedulingAccess(me: Me, permission = "schedule.read"): boolean {
  return (
    me.organization !== null &&
    me.permissions.includes(permission) &&
    hasScope(me.scope.centers) &&
    hasScope(me.scope.quadrants)
  );
}

/** Reauthentication keeps permitted drafts; a different identity, scope or center discards them. */
export function schedulingContext(identity: SessionIdentity): string {
  return JSON.stringify([
    identity.userId,
    identity.organizationSlug,
    identity.authorization,
    identity.activeCenter,
  ]);
}
