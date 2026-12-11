import type { LinkProps } from "@tanstack/react-router";
import type { Notification } from "./notification-query";

/** Kinds without an entry (relocation, permit, device) have no web destination from the inbox. */
const PERMISSIONS: Readonly<Record<string, string>> = {
  arco_request: "arco_request.read",
  export_job: "export.run",
  incident: "incident.read",
  motorcycle: "motorcycle.read",
  review_item: "review_item.read",
  shift: "shift.read",
};
function recordDestination(
  reference: NonNullable<Notification["object_ref"]>,
): LinkProps | undefined {
  if (reference.kind === "review_item")
    return reference.id ? { to: "/operations/reviews", search: { peek: reference.id } } : undefined;
  // The request has no human code: the register is its destination. The generated `kind` enum
  // does not list `arco_request` yet (gap reported in #120), so it is compared as text.
  const kind: string = reference.kind;
  if (kind === "arco_request") return { to: "/regulatory/arco-requests" };
  // A job has no human code: its notice carries the id, and the page rechecks it belongs to the user.
  if (reference.kind === "export_job")
    return reference.id
      ? { to: "/regulatory/exports/$jobId", params: { jobId: reference.id } }
      : undefined;
  if (!reference.code) return undefined;
  if (reference.kind === "shift")
    return { to: "/operations/shifts/$code", params: { code: reference.code } };
  return {
    to: reference.kind === "incident" ? "/incidents/$code" : "/fleet/motorcycles/$code",
    params: { code: reference.code },
  };
}

/** No destination can be assembled from unavailable or unauthorized object metadata. */
export function notificationDestination(
  reference: Notification["object_ref"],
  permissions: readonly string[],
): LinkProps | undefined {
  const permission = reference ? PERMISSIONS[reference.kind] : undefined;
  if (!reference?.available || !permission || !permissions.includes(permission)) return undefined;
  return recordDestination(reference);
}
