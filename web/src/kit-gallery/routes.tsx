import { createRoute, lazyRouteComponent } from "@tanstack/react-router";
import { authenticatedRoute } from "../router/base-routes";

/**
 * `/dev/kit`, the UI kit gallery: only in dev builds, or in a preview build made with
 * `VITE_UI_KIT=1` for screenshots. Vite replaces both flags at build time, so a normal
 * production bundle drops the route and its lazy chunk.
 */
const isEnabled = import.meta.env.DEV || import.meta.env["VITE_UI_KIT"] === "1";

export const kitGalleryRoutes = isEnabled
  ? [
      createRoute({
        getParentRoute: () => authenticatedRoute,
        path: "/dev/kit",
        component: lazyRouteComponent(() => import("./KitGallery"), "KitGallery"),
      }),
    ]
  : [];
