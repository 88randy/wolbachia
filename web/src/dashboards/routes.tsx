import { createRoute, lazyRouteComponent, redirect } from "@tanstack/react-router";
import type { RouteComponent } from "@tanstack/react-router";
import type { MessageKey } from "@wolbachia/i18n";
import "../router/crumb";
import { tableSearchSchema } from "../data-table/table-search-schema";
import { areaHomeRoute } from "../router/area-route";
import { authenticatedRoute } from "../router/base-routes";
import { ForbiddenError, requirePermission } from "../router/guards";
import { canAny } from "../session/can";
import { AreaErrorState } from "../states/AreaErrorState";
import {
  ENTOMOLOGY_READ,
  LARVAL_READ,
  OPERATIONS_READ,
  SNAPSHOT_READ,
  WOLBACHIA_READ,
} from "./permissions";

const LaboratoryComparisonPage = lazyRouteComponent(
  () => import("./comparison/ComparisonPage"),
  "LaboratoryComparisonPage",
);
const W56Page = lazyRouteComponent(() => import("./figures/W56Page"), "W56Page");
const SourcesPage = lazyRouteComponent(() => import("./figures/SourcesPage"), "SourcesPage");
const DashboardsHome = lazyRouteComponent(() => import("./DashboardsHome"), "DashboardsHome");
const W53Page = lazyRouteComponent(() => import("./W53Page"), "W53Page");
const W54Page = lazyRouteComponent(() => import("./prevalence/W54Page"), "W54Page");
const W54SamplesPage = lazyRouteComponent(
  () => import("./prevalence/W54SamplesPage"),
  "W54SamplesPage",
);
const W55Page = lazyRouteComponent(() => import("./figures/W55Page"), "W55Page");
const W53CountsPage = lazyRouteComponent(() => import("./W53CountsPage"), "W53CountsPage");
const LarvalDashboardPage = lazyRouteComponent(
  () => import("./larval/LarvalDashboardPage"),
  "LarvalDashboardPage",
);

const W80Page = lazyRouteComponent(() => import("./snapshots/W80Page"), "W80Page");

function entomologyDrillRoute<const Path extends string>(
  path: Path,
  component: RouteComponent,
  permissions: readonly string[],
) {
  return createRoute({
    getParentRoute: () => authenticatedRoute,
    path,
    component,
    validateSearch: tableSearchSchema,
    beforeLoad: ({ context }) => {
      for (const permission of [ENTOMOLOGY_READ, ...permissions])
        requirePermission("dashboards", context.me, permission);
    },
    errorComponent: AreaErrorState,
  });
}

function dashboardRoute<const Path extends string>(
  path: Path,
  permission: string,
  component: RouteComponent,
  crumb: MessageKey,
) {
  return createRoute({
    getParentRoute: () => authenticatedRoute,
    path,
    staticData: { crumb },
    validateSearch: tableSearchSchema,
    beforeLoad: ({ context }) => {
      requirePermission("dashboards", context.me, permission);
    },
    component,
    errorComponent: AreaErrorState,
  });
}

function prevalenceRoute<const Path extends string>(
  path: Path,
  component: RouteComponent,
  crumb: MessageKey,
) {
  return createRoute({
    getParentRoute: () => authenticatedRoute,
    path,
    component,
    staticData: { crumb },
    validateSearch: tableSearchSchema,
    beforeLoad: ({ context }) => {
      requirePermission("dashboards", context.me, WOLBACHIA_READ);
      requirePermission("dashboards", context.me, "sample.read");
    },
    errorComponent: AreaErrorState,
  });
}

/** Analysis area: home, W55 operations, W53 entomology, W54 prevalence and W56 comparison. */
export const dashboardsRoutes = [
  areaHomeRoute("dashboards", DashboardsHome),
  // Old block pages: the block drill-down now opens in W53's side panel (`?peek=<block code>`).
  createRoute({
    getParentRoute: () => authenticatedRoute,
    path: "/dashboards/entomology/blocks/$blockCode",
    validateSearch: tableSearchSchema,
    beforeLoad: ({ params, search }) => {
      // eslint-disable-next-line @typescript-eslint/only-throw-error -- router redirects are thrown by design.
      throw redirect({
        to: "/dashboards/entomology",
        search: { ...search, peek: params.blockCode },
        replace: true,
      });
    },
  }),
  entomologyDrillRoute("/dashboards/entomology/counts", W53CountsPage, ["egg_count.read"]),
  dashboardRoute(
    "/dashboards/operations/sources",
    OPERATIONS_READ,
    SourcesPage,
    "figures.sources.title",
  ),
  dashboardRoute(
    "/dashboards/operations",
    OPERATIONS_READ,
    W55Page,
    "analytics.dashboards.operations.title",
  ),
  dashboardRoute("/dashboards/snapshots", SNAPSHOT_READ, W80Page, "snapshots.list.title"),
  dashboardRoute("/dashboards/larval", LARVAL_READ, LarvalDashboardPage, "larval.dashboard.title"),
  dashboardRoute(
    "/dashboards/entomology",
    ENTOMOLOGY_READ,
    W53Page,
    "analytics.dashboards.entomology.title",
  ),
  prevalenceRoute(
    "/dashboards/wolbachia-prevalence",
    W54Page,
    "analytics.dashboards.prevalence.title",
  ),
  prevalenceRoute("/dashboards/prevalence", W54Page, "analytics.dashboards.prevalence.title"),
  prevalenceRoute("/dashboards/prevalence/samples", W54SamplesPage, "analytics.w54.samplesTitle"),
  // Old bookmarks: the sample cohort moved under its dashboard; the query string is kept.
  createRoute({
    getParentRoute: () => authenticatedRoute,
    path: "/samples",
    validateSearch: tableSearchSchema,
    beforeLoad: ({ search }) => {
      // eslint-disable-next-line @typescript-eslint/only-throw-error -- router redirects are thrown by design.
      throw redirect({ to: "/dashboards/prevalence/samples", search, replace: true });
    },
  }),
  createRoute({
    getParentRoute: () => authenticatedRoute,
    path: "/dashboards/comparison",
    staticData: { crumb: "comparison.crumb" },
    validateSearch: tableSearchSchema,
    beforeLoad: ({ context }) => {
      // Prevalence and operations metrics need their own dashboard permission; laboratory
      // indicators live on a separate page.
      if (!canAny(context.me, [OPERATIONS_READ, WOLBACHIA_READ, ENTOMOLOGY_READ])) {
        throw new ForbiddenError("dashboards");
      }
    },
    component: W56Page,
    errorComponent: AreaErrorState,
  }),
  createRoute({
    getParentRoute: () => authenticatedRoute,
    path: "/dashboards/comparison/laboratory",
    staticData: { crumb: "figures.w56.laboratory" },
    validateSearch: tableSearchSchema,
    beforeLoad: ({ context }) => {
      if (!canAny(context.me, [OPERATIONS_READ, ENTOMOLOGY_READ])) {
        throw new ForbiddenError("dashboards");
      }
    },
    component: LaboratoryComparisonPage,
    errorComponent: AreaErrorState,
  }),
];
