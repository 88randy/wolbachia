import { unwrap } from "@wolbachia/api-client";
import type { AreaDef, ReadContext } from "../area-home/area-def";
import { cursorTotal } from "../area-home/area-reads";
import { shortcut } from "../area-home/shortcut";

function arco(status: "received" | "in_progress", { client, signal }: ReadContext) {
  return client
    .GET("/api/v1/arco-requests/", { params: { query: { status } }, signal })
    .then(unwrap);
}

const ARCO = ["arco_request.read"];

/**
 * Regulatory home (issue 450): ARCO requests and data-transfer authorizations. These lists page
 * by cursor and return no total, so a figure is exact only while it fits in one page ("—" with
 * the reason otherwise). ARCO rows carry no human code (the requester reference is personal
 * data), so the area has no inbox.
 */
export const REGULATORY_HOME: AreaDef = {
  id: "regulatory",
  titleKey: "shell.nav.regulatory",
  descriptionKey: "regulatory.home.description",
  stripKey: "hub.regHome.strip",
  stages: [
    {
      id: "arco-received",
      permissions: ARCO,
      labelKey: "hub.regHome.arcoReceived",
      unitKey: "hub.regHome.unitRequests",
      link: { to: "/regulatory/arco-requests", search: { status: "received" } },
      value: cursorTotal("arco-received", (context) => arco("received", context)),
      unavailableKey: "hub.regHome.manyRows",
    },
    {
      id: "arco-in-progress",
      permissions: ARCO,
      labelKey: "hub.regHome.arcoInProgress",
      unitKey: "hub.regHome.unitRequests",
      link: { to: "/regulatory/arco-requests", search: { status: "in_progress" } },
      value: cursorTotal("arco-in-progress", (context) => arco("in_progress", context)),
      unavailableKey: "hub.regHome.manyRows",
    },
    {
      id: "transfers",
      permissions: ["transfer_authorization.read"],
      labelKey: "hub.regHome.transfersActive",
      unitKey: "hub.regHome.unitAuthorizations",
      link: { to: "/regulatory/data-transfers", search: { status: "active" } },
      value: cursorTotal("transfers-active", ({ client, signal }) =>
        client
          .GET("/api/v1/data-transfers/", { params: { query: { status: "active" } }, signal })
          .then(unwrap),
      ),
      unavailableKey: "hub.regHome.manyRows",
    },
  ],
  shortcuts: [
    shortcut(
      "transfers",
      ["transfer_authorization.read"],
      ["/regulatory/data-transfers", "regulatory.page.transfers", "regulatory.home.transfers"],
    ),
    shortcut(
      "exports",
      ["export.run"],
      ["/regulatory/exports", "regulatory.page.exports", "regulatory.home.exports"],
    ),
    shortcut(
      "arco",
      ["arco_request.read"],
      ["/regulatory/arco-requests", "regulatory.page.arco", "regulatory.home.arco"],
    ),
    shortcut(
      "access-log",
      ["access_log.read"],
      ["/regulatory/access-log", "regulatory.page.accessLog", "regulatory.home.accessLog"],
    ),
    shortcut(
      "retention",
      ["access_log.read"],
      ["/regulatory/retention", "regulatory.page.retention", "regulatory.home.retention"],
    ),
    shortcut(
      "portal",
      ["portal.manage"],
      ["/regulatory/portal-settings", "regulatory.page.portal", "regulatory.home.portal"],
    ),
  ],
};
