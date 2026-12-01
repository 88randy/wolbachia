import { screen, within } from "@testing-library/react";
import { expect, test } from "vitest";
import { createFakeApi, makeMe } from "../test/fake-api";
import { pinToday } from "../test/pin-today";
import { renderApp } from "../test/render-app";
import { drillOriginSearch } from "./drilldown-search";

pinToday();
const WEEK = "2026-W46";
const POINT = "53000000-0000-4000-8000-000000000002";
const ORIGIN = {
  week: WEEK,
  center: "center-id",
  quadrant: "quadrant-id",
  page: "3",
  view: "table",
};
const count = (overrides: Record<string, unknown> = {}) => ({
  id: "original",
  bag_code: "B-4471",
  value: 530,
  created_at: "2026-11-08T12:00:00Z",
  created_by_name: "Original author",
  is_current: false,
  ...overrides,
});

async function openCounts(results: object[]) {
  const me = makeMe({
    permissions: ["analytics.entomology.read", "egg_count.read", "quadrant.read", "reading.read"],
  });
  const api = createFakeApi({
    "GET /api/v1/me/": Response.json(me),
    "GET /api/v1/egg-counts/": () =>
      Response.json({ count: results.length, next: null, previous: null, results }),
  });
  const search = new URLSearchParams({
    ...ORIGIN,
    block_code: "0123",
    point_code: "OV-010",
    point: POINT,
    reading: "reading-id",
    reading_time: "2026-11-09T12:00:00Z",
    code: "B-4471",
  });
  const app = await renderApp({
    path: `/dashboards/entomology/counts?${search.toString()}`,
    fetch: api.fetch,
    language: "en",
  });
  return { api, app };
}

test("a bag identifies its current recount first and returns to the exact dashboard origin", async () => {
  const { api } = await openCounts([
    count(),
    count({ id: "recount", value: 512, is_current: true }),
  ]);
  const table = await screen.findByRole("table", { name: "Laboratory counts" });
  const rows = within(table).getAllByRole("row").slice(1);
  const [current, previous] = rows;
  if (!current || !previous) throw new Error("Original and recount rows were not rendered");
  expect(within(current).getByText("512")).toBeDefined();
  expect(within(current).getByText("Current")).toBeDefined();
  expect(within(previous).getByText("Not current")).toBeDefined();
  const back = screen.getByRole("link", { name: "Back to entomology" });
  expect(back.getAttribute("href")).toBe(
    `/dashboards/entomology?${new URLSearchParams(ORIGIN).toString()}`,
  );
  const trail = screen.getByRole("navigation", { name: "Drill-down path" });
  expect(within(trail).getByRole("link", { name: "0123" }).getAttribute("href")).toContain(
    "page=3&view=table",
  );
  expect(
    within(trail)
      .getByRole("link", { name: /OV-010 · Reading/ })
      .getAttribute("href"),
  ).toContain("point=OV-010");
  expect(within(trail).getByText("B-4471").getAttribute("aria-current")).toBe("page");
  const query = api.requests.find(({ path }) => path.startsWith("/api/v1/egg-counts/"))?.path;
  expect(query).toContain("page=1");
  expect(query).toContain("ordering=-created_at");
});

test("an absent bag code is plain text instead of a link to an em dash", async () => {
  await openCounts([count({ bag_code: null })]);
  const table = await screen.findByRole("table", { name: "Laboratory counts" });
  expect(within(table).queryByRole("link")).toBeNull();
  expect(within(table).queryByRole("button", { name: "View origin of bag —" })).toBeNull();
  expect(within(table).getByText("—")).toBeDefined();
});

test("dashboard origin ignores drill paging and internal record identifiers", () => {
  expect(
    drillOriginSearch({ ...ORIGIN, drill_page: "2", block: "internal-id", point: "OV-010" }, WEEK),
  ).toEqual(ORIGIN);
});
