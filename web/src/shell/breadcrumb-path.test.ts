import { expect, test } from "vitest";
import { QueryClient } from "@tanstack/react-query";
import { createMemoryHistory } from "@tanstack/react-router";
import type { ApiClient } from "@wolbachia/api-client";
import { AREAS } from "../router/areas";
import { createAppRouter } from "../router/router";
import type { MessageKey } from "@wolbachia/i18n";
import "../router/crumb";
import { breadcrumbTrailOf, breadcrumbsOf } from "./breadcrumb-path";

test("inventory ancestors and new-lot are translated while real record codes stay literal", () => {
  expect(breadcrumbsOf("/inventory/lots/new").map((part) => part.key)).toEqual([
    "shell.nav.inventory",
    "inventory.page.lots",
    "inventory.page.newLot",
  ]);
  for (const resource of ["supplies", "lots", "locations"]) {
    const entries = breadcrumbsOf("/inventory/" + resource + "/locations");
    expect(entries[1]?.key).toBe("inventory.page." + resource);
    expect(entries[2]).toMatchObject({ label: "locations", isCurrent: true, isLinked: false });
    expect(entries[2]?.key).toBeUndefined();
  }
});

test("permit segments are translated and the record code stays literal", () => {
  expect(breadcrumbsOf("/releases/permits").map((part) => part.key)).toEqual([
    "shell.nav.releases",
    "permits.list.title",
  ]);
  expect(breadcrumbsOf("/releases/permit-types")[1]?.key).toBe("permits.types.title");
  const record = breadcrumbsOf("/releases/permits/PERMIT-DEMO-01")[2];
  expect(record).toMatchObject({ label: "PERMIT-DEMO-01", isLinked: false });
  expect(record?.key).toBeUndefined();
});

test("a quadrant sub-page links its code back to the quadrant record", () => {
  for (const path of ["/quadrants/Q-1/points/P-1", "/quadrants/Q-1/closure"])
    expect(breadcrumbTrailOf(path)[1]).toMatchObject({
      label: "Q-1",
      isLinked: true,
      to: "/quadrants/Q-1/versions",
    });
  // On the record itself the code is not a link to the same page.
  expect(breadcrumbTrailOf("/quadrants/Q-1/versions")[1]).toMatchObject({ isLinked: false });
});

test("photo counting translates its last segment and links the bag code to its history", () => {
  const entries = breadcrumbsOf("/lab/egg-counts/B-031/annotate");
  // The bag has no record page: its code goes back to the bag's W4 history.
  expect(entries[2]).toMatchObject({ label: "B-031", isLinked: true, to: "/records/bag/B-031" });
  expect(entries[3]).toMatchObject({ key: "labAnnotation.editor.action", isCurrent: true });
});

test("a record code above the current page links back to its record page", () => {
  const source = {
    crumbOf: () => undefined,
    isRoute: (path: string) => path === "/inventory/lots/LOT-01" || path === "/inventory/lots",
  };
  const entries = breadcrumbsOf("/inventory/lots/LOT-01/conditions", source);
  expect(entries[2]).toMatchObject({ label: "LOT-01", isLinked: true, isCurrent: false });
  expect(breadcrumbsOf("/inventory/lots/LOT-01", source)[2]).toMatchObject({ isLinked: false });
});

test("every static segment of a registered route has a breadcrumb label", () => {
  const router = createAppRouter({
    client: {} as ApiClient,
    queryClient: new QueryClient(),
    history: createMemoryHistory(),
  });
  const routes: Record<string, { options: { staticData?: { crumb?: MessageKey } } }> =
    router.routesByPath;
  const source = {
    crumbOf: (path: string) => routes[path]?.options.staticData?.crumb,
    isRoute: (path: string) => path in routes,
  };
  const unlabeled = Object.keys(router.routesByPath).flatMap((path) => {
    const parts = path.split("/").filter(Boolean);
    if (!AREAS.some((area) => area.path === `/${parts[0] ?? ""}`)) return [];
    return breadcrumbsOf(path, source)
      .filter((entry, index) => !parts[index]?.startsWith("$") && entry.key === undefined)
      .map((entry) => `${path} -> ${entry.label}`);
  });
  expect(unlabeled).toEqual([]);
});
