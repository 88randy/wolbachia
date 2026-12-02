import { unwrap } from "@wolbachia/api-client";
import type { AreaDef, ReadContext } from "../area-home/area-def";
import { INBOX_ROWS } from "../area-home/area-def";
import { total } from "../area-home/area-reads";

function motorcycles(isBlocked: boolean, { client, signal, center }: ReadContext) {
  return client
    .GET("/api/v1/motorcycles/", {
      params: { query: { ...center, is_blocked: isBlocked, page_size: 1 } },
      signal,
    })
    .then(unwrap);
}

/** Fleet home (issue 450): motorcycles ready to ride, blocked ones, and those out on a shift. */
export const FLEET_HOME: AreaDef = {
  id: "fleet",
  titleKey: "shell.nav.fleet",
  descriptionKey: "hub.fleet.description",
  stripKey: "hub.fleetHome.strip",
  stages: [
    {
      id: "available",
      permissions: ["motorcycle.read"],
      labelKey: "fleet.status.available",
      unitKey: "hub.fleetHome.unitMotorcycles",
      link: { to: "/fleet/motorcycles", search: { is_blocked: "false" } },
      value: total("motorcycles-available", (context) => motorcycles(false, context)),
      badge: {
        tone: "critical",
        labelKey: "fleet.status.blocked",
        shortKey: "hub.fleetHome.badgeBlocked",
        link: { to: "/fleet/motorcycles", search: { is_blocked: "true" } },
        value: total("motorcycles-blocked", (context) => motorcycles(true, context)),
      },
    },
    {
      id: "on-shift",
      permissions: ["shift.read"],
      labelKey: "hub.fleetHome.onShift",
      unitKey: "hub.opsHome.unitShifts",
      link: { to: "/operations/shifts", search: { status: "open" } },
      value: total("shifts-open", ({ client, signal, center }) =>
        client
          .GET("/api/v1/shifts/", {
            params: { query: { ...center, status: "open", page_size: 1 } },
            signal,
          })
          .then(unwrap),
      ),
    },
  ],
  inbox: {
    titleKey: "hub.fleetHome.inbox",
    sources: [
      {
        kind: "blocked",
        key: "blocked",
        viewAll: { to: "/fleet/motorcycles", search: { is_blocked: "true" } },
        permissions: ["motorcycle.read"],
        actionKey: "hub.fleetHome.kindBlocked",
        titleKey: "hub.fleetHome.blockedTitle",
        tone: "critical",
        read: async ({ client, signal, center }) =>
          unwrap(
            await client.GET("/api/v1/motorcycles/", {
              params: {
                query: { ...center, is_blocked: true, ordering: "code", page_size: INBOX_ROWS },
              },
              signal,
            }),
          ).results.map((row) => ({
            id: row.id,
            code: row.code,
            link: { to: "/fleet/motorcycles/$code", params: { code: row.code } },
          })),
      },
    ],
  },
  shortcuts: [
    {
      id: "motorcycles",
      permissions: ["motorcycle.read"],
      labelKey: "fleet.page.title",
      descriptionKey: "hub.fleet.motorcycles",
      link: { to: "/fleet/motorcycles" },
    },
  ],
};
