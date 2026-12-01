import { Fragment, useLayoutEffect } from "react";
import type { ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useMe } from "../session/use-me";
import { useSessionIdentity } from "../session/use-session-identity";
import { NoPermissionState } from "../states/NoPermissionState";
import { hasSchedulingAccess, schedulingContext } from "./scheduling-access";

/** Retire old responses and in-memory imports/move dialogs before another scope can use them. */
export function SchedulingAccess({
  children,
  permission = "schedule.read",
}: {
  children: ReactNode;
  permission?: string;
}) {
  const me = useMe();
  const identity = useSessionIdentity();
  const cache = useQueryClient();
  const { userId, organizationSlug, authorization, activeCenter } = identity;
  useLayoutEffect(() => {
    const obsolete = {
      predicate: (query: { queryKey: readonly unknown[]; meta?: Record<string, unknown> }) =>
        ["schedule", "assignments", "risk"].includes(String(query.queryKey[3])) &&
        (query.queryKey[1] !== userId ||
          query.queryKey[2] !== organizationSlug ||
          query.meta?.["authorization"] !== authorization),
    };
    void cache.cancelQueries(obsolete);
    cache.removeQueries(obsolete);
  }, [cache, userId, organizationSlug, authorization, activeCenter]);
  if (!hasSchedulingAccess(me, permission)) return <NoPermissionState areaId="scheduling" />;
  return <Fragment key={schedulingContext(identity)}>{children}</Fragment>;
}
