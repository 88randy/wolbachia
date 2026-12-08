import { createRoute, lazyRouteComponent } from "@tanstack/react-router";
import type { MessageKey } from "@wolbachia/i18n";
import "../router/crumb";
import type { RouteComponent } from "@tanstack/react-router";
import { tableSearchSchema } from "../data-table/table-search-schema";
import { areaHomeRoute } from "../router/area-route";
import { authenticatedRoute } from "../router/base-routes";
import { withPreload } from "../router/with-preload";
import { ForbiddenError } from "../router/guards";
import { AreaErrorState } from "../states/AreaErrorState";

const AccessLogPage = lazyRouteComponent(() => import("./access/AccessLogPage"), "AccessLogPage");
const ArcoPage = lazyRouteComponent(() => import("./arco/ArcoPage"), "ArcoPage");
const ExportsPage = lazyRouteComponent(() => import("./exports/ExportsPage"), "ExportsPage");
const ExportJobPage = lazyRouteComponent(() => import("./exports/ExportJobPage"), "ExportJobPage");
const PortalSettingsPage = lazyRouteComponent(
  () => import("./portal-settings/PortalSettingsPage"),
  "PortalSettingsPage",
);
const RetentionPage = lazyRouteComponent(
  () => import("./retention/RetentionPage"),
  "RetentionPage",
);
const RegulatoryHome = lazyRouteComponent(() => import("./RegulatoryHome"), "RegulatoryHome");
const DataTransfersPage = lazyRouteComponent(
  () => import("./transfers/DataTransfersPage"),
  "DataTransfersPage",
);

/** A screen of the area: needs the one permission that opens it (the backend re-checks). */
function screen<const Path extends string>(
  path: Path,
  permission: string,
  component: RouteComponent,
  crumb?: MessageKey,
) {
  return createRoute({
    getParentRoute: () => authenticatedRoute,
    path,
    ...(crumb ? { staticData: { crumb } } : {}),
    validateSearch: tableSearchSchema,
    beforeLoad: ({ context }) => {
      if (!context.me.permissions.includes(permission)) throw new ForbiddenError("regulatory");
    },
    component,
    errorComponent: AreaErrorState,
  });
}

/** Regulatory area: W59 transfers, W57 exports, W58 ARCO, W60 access log, portal settings. */
export const regulatoryRoutes = [
  areaHomeRoute("regulatory", RegulatoryHome),
  screen("/regulatory/data-transfers", "transfer_authorization.read", DataTransfersPage),
  screen("/regulatory/exports", "export.run", ExportsPage),
  screen("/regulatory/exports/$jobId", "export.run", ExportJobPage, "regulatory.exportJob.title"),
  screen("/regulatory/arco-requests", "arco_request.read", ArcoPage),
  screen(
    "/regulatory/access-log",
    "access_log.read",
    withPreload(() => <AccessLogPage tab="access" />, AccessLogPage),
  ),
  screen(
    "/regulatory/access-log/export-receipts",
    "access_log.read",
    withPreload(() => <AccessLogPage tab="exports" />, AccessLogPage),
  ),
  screen("/regulatory/retention", "access_log.read", RetentionPage),
  screen("/regulatory/portal-settings", "portal.manage", PortalSettingsPage),
];
