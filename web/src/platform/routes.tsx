import { createRoute, lazyRouteComponent } from "@tanstack/react-router";
import { tableSearchSchema } from "../data-table/table-search-schema";
import { areaListHomeRoute, areaOf } from "../router/area-route";
import { authenticatedRoute } from "../router/base-routes";
import { withPreload } from "../router/with-preload";
import { requireAreaAccess } from "../router/guards";
import { AreaErrorState } from "../states/AreaErrorState";

const OrganizationDetailPage = lazyRouteComponent(
  () => import("./OrganizationDetailPage"),
  "OrganizationDetailPage",
);
const OrganizationsPage = lazyRouteComponent(
  () => import("./OrganizationsPage"),
  "OrganizationsPage",
);
const NewOrganizationWizard = lazyRouteComponent(
  () => import("./wizard/NewOrganizationWizard"),
  "NewOrganizationWizard",
);

const PlatformHolidaysPage = lazyRouteComponent(
  () => import("../holidays/PlatformHolidaysPage"),
  "PlatformHolidaysPage",
);

const area = areaOf("platform");

const newOrganizationRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: "/platform/new-organization",
  staticData: { crumb: "platform.wizard.title" },
  beforeLoad: ({ context }) => {
    requireAreaAccess(area, context.me);
  },
  component: NewOrganizationWizard,
  errorComponent: AreaErrorState,
});

// W77; the segment is a reserved organization slug in the backend.
const holidayCalendarsRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: "/platform/holiday-calendars",
  staticData: { crumb: "holidays.platform.title" },
  beforeLoad: ({ context }) => {
    requireAreaAccess(area, context.me);
  },
  component: PlatformHolidaysPage,
  errorComponent: AreaErrorState,
});

const organizationRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: "/platform/$slug",
  validateSearch: tableSearchSchema,
  beforeLoad: ({ context }) => {
    requireAreaAccess(area, context.me);
  },
  component: withPreload(function OrganizationRoute() {
    const { slug } = organizationRoute.useParams();
    const search = organizationRoute.useSearch();
    return <OrganizationDetailPage slug={slug} highlightLogo={search["logo"] === "1"} />;
  }, OrganizationDetailPage),
  errorComponent: AreaErrorState,
});

/** Platform area: organizations list, the wizard, W77 holiday calendars and an organization record. */
export const platformRoutes = [
  areaListHomeRoute("platform", OrganizationsPage),
  newOrganizationRoute,
  holidayCalendarsRoute,
  organizationRoute,
];
