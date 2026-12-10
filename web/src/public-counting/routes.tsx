import { createRoute, lazyRouteComponent } from "@tanstack/react-router";
import { rootRoute } from "../router/base-routes";

const ContributePage = lazyRouteComponent(() => import("./ContributePage"), "ContributePage");

/** Public counting link (#458): own layout, no session; the token travels in `#t=` only. */
export const contributeRoutes = [
  createRoute({
    getParentRoute: () => rootRoute,
    path: "/contribute/$orgSlug",
    component: ContributePage,
  }),
];
