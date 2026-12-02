import type { Schemas } from "@wolbachia/api-client";
import userEvent from "@testing-library/user-event";
import { screen, within } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { createFakeApi, makeMe } from "../../test/fake-api";
import { pinToday } from "../../test/pin-today";
import { renderApp } from "../../test/render-app";

pinToday();
afterEach(() => vi.restoreAllMocks());

const LINKS = {
  dashboard: "operations",
  date_from: "2026-10-13",
  date_to: "2026-11-09",
  cohort: "planned",
};
function figure(overrides: Partial<Schemas["Figure"]> = {}): Schemas["Figure"] {
  return {
    value: 3,
    unit: "count",
    numerator: 3,
    denominator: null,
    reason: null,
    exclusions: {},
    bands: [],
    partial: false,
    cutoff: "2026-11-09T12:00:00Z",
    link_filters: LINKS,
    source_endpoint: "/api/v1/schedule/",
    temporal_basis: "due_date",
    ...overrides,
  };
}
const UNAVAILABLE = {
  value: null,
  numerator: null,
  denominator: null,
  link_filters: {},
  source_endpoint: null,
};
const FILTERS = {
  date_from: "2026-10-13",
  date_to: "2026-11-09",
  granularity: "week" as const,
  center: null,
  quadrant: null,
};
const operations = (): Schemas["OperationsDashboard"] => ({
  cutoff: "2026-11-09T12:00:00Z",
  filters: FILTERS,
  figures: {
    tasks_planned: figure({ value: 0, numerator: 0 }),
    tasks_done: figure({ value: 7, numerator: 7, link_filters: { ...LINKS, cohort: "done" } }),
    coverage: figure({
      value: 87.5,
      unit: "percent",
      numerator: 7,
      denominator: 8,
      partial: true,
      numerator_link_filters: { ...LINKS, cohort: "done" },
    }),
    couriers_in_field: figure({ ...UNAVAILABLE, reason: "quadrant_not_applicable" }),
    incidents_open: figure({ value: 2, numerator: 2, temporal_basis: "current" }),
    incidents_closed: figure({ ...UNAVAILABLE, reason: "source_permission_denied" }),
    fuel_litres_per_km: figure({
      value: 0.0312,
      unit: "litres_per_km",
      numerator: 12.5,
      denominator: 400,
      exclusions: { voided: 1, unapplied: 0, provisional: 2 },
      source_endpoint: "/api/v1/fuel-loads/",
      denominator_source_endpoint: "/api/v1/shifts/",
      denominator_link_filters: { ...LINKS, cohort: "kilometres" },
      link_filters: { ...LINKS, cohort: "fuel" },
    }),
    supply: figure({ ...UNAVAILABLE, reason: "missing_source_endpoint" }),
    sync: figure({ ...UNAVAILABLE, reason: "missing_source_endpoint" }),
  },
});
const OPERATIONS_ME = () => Response.json(makeMe({ permissions: ["analytics.operations.read"] }));
const card = (name: string | RegExp) =>
  screen.findByRole("heading", { name }).then((heading) => heading.closest("li") as HTMLElement);

test("W55 keeps a measured zero apart from unavailable figures and states why", async () => {
  const api = createFakeApi({
    "GET /api/v1/me/": OPERATIONS_ME,
    "GET /api/v1/dashboards/operations/": Response.json(operations()),
  });
  await renderApp({ path: "/dashboards/operations", fetch: api.fetch, language: "en" });
  const planned = await card("Tasks planned");
  expect(planned.textContent).toContain("0");
  expect(planned.textContent).not.toContain("—");
  const fleet = await card("Couriers in the field");
  expect(fleet.textContent).toContain("—");
  expect(within(fleet).getByRole("button", { name: /Not applicable by quadrant/ })).toBeDefined();
  const closed = await card("Closed incidents");
  expect(within(closed).getByRole("button", { name: /you do not have permission/ })).toBeDefined();
  expect(closed.querySelector("a")).toBeNull();
  const supplies = await card("Supplies");
  expect(
    within(supplies).getByRole("button", { name: /there is no data source yet/ }),
  ).toBeDefined();
});

test("W55 links every number to its source list with the exact API filters and marks partial periods", async () => {
  const api = createFakeApi({
    "GET /api/v1/me/": OPERATIONS_ME,
    "GET /api/v1/dashboards/operations/": Response.json(operations()),
  });
  await renderApp({ path: "/dashboards/operations", fetch: api.fetch, language: "en" });
  const coverage = await card("Coverage");
  expect(coverage.textContent).toContain("87.5 %");
  // The open period is said once for the page, not on every tile.
  expect(coverage.textContent).not.toContain("Partial period");
  expect(screen.getAllByText("Partial period; the figures may change.")).toHaveLength(1);
  const done = within(coverage).getByRole("link", { name: "7" });
  expect(done.getAttribute("href")).toContain("/dashboards/operations/sources");
  expect(done.getAttribute("href")).toContain("cohort=done");
  expect(done.getAttribute("href")).toContain("endpoint=%2Fapi%2Fv1%2Fschedule%2F");
  const planned = within(coverage).getByRole("link", { name: "8" });
  expect(planned.getAttribute("href")).toContain("cohort=planned");
  const fuel = await card(/Fuel/);
  const kilometres = within(fuel).getByRole("link", { name: "400" });
  expect(kilometres.getAttribute("href")).toContain("endpoint=%2Fapi%2Fv1%2Fshifts%2F");
  expect(kilometres.getAttribute("href")).toContain("cohort=kilometres");
  // Exclusions collapse into one line; the popover lists each cohort with its link.
  await userEvent.click(within(fuel).getByRole("button", { name: "Excluded: 3" }));
  const provisional = await screen.findByRole("link", { name: /Provisional/ });
  expect(provisional.getAttribute("href")).toContain("cohort=provisional");
  expect(provisional.getAttribute("href")).toContain("endpoint=%2Fapi%2Fv1%2Ffuel-loads%2F");
});

function comparisonRow(
  overrides: Partial<Schemas["FigureComparisonRow"]> = {},
): Schemas["FigureComparisonRow"] {
  return {
    id: "q1",
    center_id: "c1",
    center_name: "North",
    quadrant_id: "q1",
    quadrant_code: "C-07",
    figure: figure({ value: 4, numerator: 4, temporal_basis: "current" }),
    previous_figure: figure({
      ...UNAVAILABLE,
      reason: "historical_snapshot_unavailable",
      temporal_basis: "current",
    }),
    previous_value: null,
    delta: null,
    ...overrides,
  };
}
const comparison = (results: Schemas["FigureComparisonRow"][]): Schemas["FigureComparison"] => ({
  cutoff: "2026-11-09T12:00:00Z",
  metric: "incidents_open",
  group_by: "quadrant",
  filters: FILTERS,
  previous_filters: { ...FILTERS, date_from: "2026-09-15", date_to: "2026-10-12" },
  count: results.length,
  next: null,
  previous: null,
  results,
});

test("W56 shows a dash and the reason when previous or delta is null, and a signed delta otherwise", async () => {
  const api = createFakeApi({
    "GET /api/v1/me/": OPERATIONS_ME,
    "GET /api/v1/dashboards/compare/": Response.json(
      comparison([
        comparisonRow(),
        comparisonRow({
          id: "q2",
          quadrant_code: "C-09",
          figure: figure({ value: 50, unit: "percent", numerator: 5, denominator: 10 }),
          previous_figure: figure({ value: 45, unit: "percent" }),
          previous_value: 45,
          delta: 5,
        }),
      ]),
    ),
  });
  await renderApp({
    path: "/dashboards/comparison?metric=incidents_open",
    fetch: api.fetch,
    language: "en",
  });
  const table = await screen.findByRole("table", { name: /by quadrant/ });
  const [, first = "", second = ""] = within(table)
    .getAllByRole("row")
    .map((row) => row.textContent);
  expect(first).toContain("history is not stored");
  // Both the previous figure and the change explain the dash with the same reason.
  expect(first.split("history is not stored")).toHaveLength(3);
  expect(second).toContain("+5");
  expect(second).toContain("Up");
  expect(screen.getAllByRole("region", { name: /by quadrant/ }).some((r) => r.tabIndex === 0)).toBe(
    true,
  );
  expect(api.requests.find(({ path }) => path.includes("dashboards/compare"))?.path).toContain(
    "metric=incidents_open",
  );
});

test("W56 only offers the metrics the profile may read", async () => {
  const api = createFakeApi({
    "GET /api/v1/me/": () => Response.json(makeMe({ permissions: ["analytics.wolbachia.read"] })),
    "GET /api/v1/dashboards/compare/": Response.json({ ...comparison([]), metric: "prevalence" }),
  });
  await renderApp({ path: "/dashboards/comparison", fetch: api.fetch, language: "en" });
  await screen.findByText("There is no data to compare in this period.");
  expect(api.requests.find(({ path }) => path.includes("dashboards/compare"))?.path).toContain(
    "metric=prevalence",
  );
});

test.each([
  {
    metric: "fuel_litres_per_km",
    current: operations().figures.fuel_litres_per_km,
    expected: "0.0312",
  },
  {
    metric: "coverage",
    current: figure({ value: 12.345, unit: "percent", numerator: 12345, denominator: 100000 }),
    expected: "12.3 %",
  },
])(
  "W56 keeps $metric precision equal in its chart label and table",
  async ({ metric, current, expected }) => {
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue(
      new DOMRect(0, 0, 640, 76),
    );
    const api = createFakeApi({
      "GET /api/v1/me/": OPERATIONS_ME,
      "GET /api/v1/dashboards/compare/": Response.json({
        ...comparison([
          comparisonRow({
            id: "c1",
            quadrant_id: null,
            quadrant_code: null,
            figure: current,
          }),
        ]),
        metric,
        group_by: "center",
      }),
    });
    await renderApp({
      path: `/dashboards/comparison?metric=${metric}&group_by=center`,
      fetch: api.fetch,
      language: "en",
    });
    const table = await screen.findByRole("table", { name: /by center/ });
    expect(within(table).getByRole("link", { name: expected })).toBeDefined();
    const chart = screen.getByRole("img", { name: /by center/ });
    expect(
      await within(chart).findAllByText(
        (_, node) => node?.textContent.replace(/\s/g, "") === expected.replace(/\s/g, ""),
      ),
    ).not.toHaveLength(0);
  },
);

test("the source page reads the figure list in dashboard mode and refuses unknown sources", async () => {
  const api = createFakeApi({
    "GET /api/v1/me/": OPERATIONS_ME,
    "GET /api/v1/schedule/": Response.json({
      count: 1,
      next: null,
      previous: null,
      results: [],
      dashboard_sources: [
        {
          id: "t1",
          code: "P1:visit:2026-11-02",
          point: "p",
          date: "2026-11-02",
          is_completed: true,
        },
      ],
      revision: 1,
      load: [],
      target: 0,
    }),
  });
  await renderApp({
    path: "/dashboards/operations/sources?endpoint=%2Fapi%2Fv1%2Fschedule%2F&dashboard=operations&cohort=done&date_from=2026-10-13&date_to=2026-11-09",
    fetch: api.fetch,
    language: "en",
  });
  expect(await screen.findByText("P1:visit:2026-11-02")).toBeDefined();
  const path = api.requests.find((request) => request.path.includes("/schedule/"))?.path ?? "";
  expect(path).toContain("dashboard=operations");
  expect(path).toContain("cohort=done");
  expect(path).toContain("date_from=2026-10-13");
});

test("the source page requests nothing for an endpoint that is not a figure source", async () => {
  const api = createFakeApi({ "GET /api/v1/me/": OPERATIONS_ME });
  await renderApp({
    path: "/dashboards/operations/sources?endpoint=%2Fapi%2Fv1%2Fusers%2F",
    fetch: api.fetch,
    language: "en",
  });
  expect(await screen.findByText("This link does not belong to a dashboard figure.")).toBeDefined();
  expect(api.requests.every((request) => request.path.includes("/me/"))).toBe(true);
});
