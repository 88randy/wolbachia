import type { Schemas } from "@wolbachia/api-client";
import { act, screen, waitFor, within } from "@testing-library/react";
import { expect, test } from "vitest";
import { apiError, createFakeApi, makeMe } from "../../test/fake-api";
import { pinToday } from "../../test/pin-today";
import { renderApp } from "../../test/render-app";
import { prevalenceChart } from "./w54-chart";

pinToday();
const PERMISSIONS = ["analytics.wolbachia.read", "sample.read"];
const FILTERS = {
  dashboard: "prevalence" as const,
  date_from: "2026-11-02",
  date_to: "2026-11-08",
  cohort_status: "valid" as const,
};
function metric(overrides: Partial<Schemas["PrevalenceMetric"]> = {}): Schemas["PrevalenceMetric"] {
  return {
    value: 50,
    unit: "percent",
    numerator: 5,
    denominator: 10,
    n: 10,
    reason: null,
    exclusions: {
      invalid: 1,
      disputed: 2,
      unreceived: 0,
      missing_result: 0,
      voided: 1,
      unapplied: 0,
    },
    bands: [],
    partial: false,
    cutoff: "2026-11-09T12:00:00Z",
    confidence_interval: { method: "wilson", level: 0.95, lower: 23.7, upper: 76.3 },
    internal_target: { value: 80, unit: "percent", informational: true, version: "OP10-v1" },
    link_filters: FILTERS,
    numerator_link_filters: { ...FILTERS, cohort_status: "positive" },
    ...overrides,
  };
}
function dashboard(figure = metric()): Schemas["PrevalenceDashboard"] {
  return {
    cutoff: figure.cutoff,
    filters: {
      date_from: FILTERS.date_from,
      date_to: FILTERS.date_to,
      granularity: "week",
      center: null,
      quadrant: null,
    },
    metric: figure,
    series: [{ period: "2026-11-02", epi_week: "2026-W45", metric: figure }],
  };
}
async function openDashboard(
  options: {
    figure?: Schemas["PrevalenceMetric"];
    permissions?: string[];
    status?: number;
    path?: string;
  } = {},
) {
  const me = makeMe({ permissions: options.permissions ?? PERMISSIONS });
  const api = createFakeApi({
    "GET /api/v1/me/": Response.json(me),
    "GET /api/v1/dashboards/prevalence/": () =>
      options.status
        ? apiError(options.status, "not_found")
        : Response.json(dashboard(options.figure)),
  });
  const app = await renderApp({
    path: options.path ?? "/dashboards/prevalence",
    language: "en",
    fetch: api.fetch,
  });
  return { api, app };
}

test("W54 shows server Wilson, valid cohort, exclusions and the identical keyboard table", async () => {
  const { api } = await openDashboard({ figure: metric({ partial: true }) });
  const summary = await screen.findByRole("list", { name: "Valid sample summary" });
  expect(summary.textContent).toContain("50 %");
  expect(summary.textContent).toContain("23.7–76.3 %");
  expect(summary.textContent).toContain("80 %");
  const table = screen.getByRole("table", { name: "Prevalence by period" });
  expect(table.textContent).toContain("Epidemiological week 45 of 2026");
  expect(table.textContent).not.toContain("2026-W45");
  expect(table.textContent).toContain("23.7–76.3 %");
  expect(within(table).getByText("Partial week")).toBeDefined();
  expect(
    within(table)
      .getByRole("link", { name: /^5: open the list/ })
      .getAttribute("href"),
  ).toContain("cohort_status=positive");
  expect(
    within(table)
      .getAllByRole("link", { name: /^10: open the list/ })[0]
      ?.getAttribute("href"),
  ).toContain("date_from=2026-11-02");
  expect(screen.getByRole("link", { name: /Invalid.*1/ }).getAttribute("href")).toContain(
    "cohort_status=invalid",
  );
  expect(screen.getByRole("region", { name: "Prevalence by period" }).tabIndex).toBe(0);
  expect(api.requests.some(({ path }) => path.includes("analytics/wolbachia-prevalence"))).toBe(
    false,
  );
});

test("measured zero retains its Wilson interval and stays distinct from no valid samples", async () => {
  await openDashboard({
    figure: metric({
      value: 0,
      numerator: 0,
      confidence_interval: { method: "wilson", level: 0.95, lower: 0, upper: 27.8 },
    }),
  });
  const summary = await screen.findByRole("list", { name: "Valid sample summary" });
  expect(summary.textContent).toContain("0 %");
  expect(summary.textContent).toContain("0–27.8 %");
  expect(
    screen.queryByText("No valid tested samples; prevalence and its interval are unavailable."),
  ).toBeNull();
});

test("denominator zero shows an unavailable value with its reason rather than a measured zero", async () => {
  await openDashboard({
    figure: metric({
      value: null,
      numerator: 0,
      denominator: 0,
      n: 0,
      reason: "zero_denominator",
      confidence_interval: { method: "wilson", level: 0.95, lower: null, upper: null },
    }),
  });
  const summary = await screen.findByRole("list", { name: "Valid sample summary" });
  expect(summary.textContent).toContain("—");
  expect(
    within(summary).getByText(
      "No valid tested samples; prevalence and its interval are unavailable.",
    ),
  ).toBeDefined();
  expect(within(summary).queryByRole("link", { name: "0 %" })).toBeNull();
  // An unavailable value or interval has no cohort to list: plain text, not a link to nothing.
  expect(within(summary).queryByRole("link", { name: "—" })).toBeNull();
  const table = screen.getByRole("table", { name: "Prevalence by period" });
  expect(within(table).queryByRole("link", { name: "—" })).toBeNull();
  expect(within(table).getAllByText("—").length).toBeGreaterThanOrEqual(2);
});

test("an unknown reason code still explains the unavailable value", async () => {
  await openDashboard({
    figure: metric({
      value: null,
      reason: "something_new",
      confidence_interval: { method: "wilson", level: 0.95, lower: null, upper: null },
    }),
  });
  const summary = await screen.findByRole("list", { name: "Valid sample summary" });
  expect(within(summary).getByText(/No value available/)).toBeDefined();
  expect(within(summary).queryByText(/No valid tested samples/)).toBeNull();
});

test("the informational target is plain text, never a link to a cohort", async () => {
  await openDashboard();
  const summary = await screen.findByRole("list", { name: "Valid sample summary" });
  expect(within(summary).getByText("80 %")).toBeDefined();
  expect(within(summary).queryByRole("link", { name: "80 %" })).toBeNull();
});

test("the week label is localized from the API label and area chips name their dimension", async () => {
  const me = makeMe({ permissions: PERMISSIONS });
  const api = createFakeApi({
    "GET /api/v1/me/": Response.json(me),
    "GET /api/v1/dashboards/prevalence/": Response.json(dashboard()),
  });
  await renderApp({
    path: "/dashboards/prevalence?center=a&quadrant=b",
    language: "es-MX",
    fetch: api.fetch,
  });
  const table = await screen.findByRole("table", { name: "Prevalencia por periodo" });
  expect(table.textContent).toContain("Semana epidemiológica 45 de 2026");
  expect(table.textContent).not.toContain("2026-W45");
  const chips = screen.getByRole("group", { name: "Filtros aplicados" });
  expect(within(chips).getByRole("button", { name: /Centro:/ })).toBeDefined();
  expect(within(chips).getByRole("button", { name: /Cuadrante:/ })).toBeDefined();
});

test("Clear filters appears only when a filter differs from the default", async () => {
  await openDashboard();
  await screen.findByRole("list", { name: "Valid sample summary" });
  expect(screen.queryByRole("button", { name: "Clear filters" })).toBeNull();
});

test("Clear filters is offered once a non-default period is chosen", async () => {
  await openDashboard({ path: "/dashboards/prevalence?period=4w" });
  await screen.findByRole("list", { name: "Valid sample summary" });
  expect(screen.getByRole("button", { name: "Clear filters" })).toBeDefined();
});

test.each([{ permissions: ["sample.read"] }, { permissions: ["analytics.wolbachia.read"] }])(
  "W54 denies a deep link without both action permissions: %s",
  async ({ permissions }) => {
    const { api } = await openDashboard({ permissions });
    await screen.findByRole("heading", { name: "You don't have access to this section" });
    expect(api.requests.some(({ path }) => path.includes("dashboards/prevalence"))).toBe(false);
  },
);

test("an unavailable area filter shows the same error without exposing figures", async () => {
  await openDashboard({ status: 404, path: "/dashboards/prevalence?quadrant=foreign" });
  await screen.findByText("We could not load this dashboard.");
  expect(screen.queryByRole("list", { name: "Valid sample summary" })).toBeNull();
});

test("the chart preserves API week labels, Wilson bounds, n and null gaps without sampling", () => {
  const known = dashboard(
    metric({
      value: 0,
      numerator: 0,
      partial: true,
      confidence_interval: { method: "wilson", level: 0.95, lower: 0, upper: 27.8 },
    }),
  ).series;
  const unknown = {
    period: "2026-11-09",
    epi_week: "2026-W46",
    metric: metric({
      value: null,
      n: 0,
      confidence_interval: { method: "wilson", level: 0.95, lower: null, upper: null },
    }),
  };
  const chart = prevalenceChart([...known, unknown], {
    partial: "Partial week",
    period: (point) => point.epi_week ?? point.period,
  });
  expect(chart.rows).toEqual([
    { x: "2026-W45 · Partial week", s0: 0, s0n: 10, b0: [0, 27.8] },
    { x: "2026-W46", s0: null, s0n: 0, b0: null },
  ]);
});

test("scope changes clear old prevalence while the new scoped response is held", async () => {
  const { api, app } = await openDashboard();
  await screen.findByRole("list", { name: "Valid sample summary" });
  let release!: (response: Response) => void;
  const response = new Promise<Response>((resolve) => {
    release = resolve;
  });
  api.setRoute("GET /api/v1/dashboards/prevalence/", () => response);
  api.setRoute(
    "GET /api/v1/me/",
    Response.json(
      makeMe({
        permissions: PERMISSIONS,
        scope: { centers: { mode: "selected", ids: [] }, quadrants: { mode: "all", ids: [] } },
      }),
    ),
  );
  await act(async () => {
    await app.queryClient.refetchQueries({ queryKey: ["me"] });
  });
  await waitFor(() => {
    expect(screen.queryByRole("list", { name: "Valid sample summary" })).toBeNull();
  });
  await act(async () => {
    release(
      Response.json(
        dashboard(
          metric({
            value: null,
            numerator: 0,
            denominator: 0,
            n: 0,
            reason: "zero_denominator",
            confidence_interval: { method: "wilson", level: 0.95, lower: null, upper: null },
          }),
        ),
      ),
    );
    await response;
  });
});
