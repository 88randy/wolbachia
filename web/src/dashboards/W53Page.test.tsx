import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, test } from "vitest";
import { apiError, createFakeApi, makeMe } from "../test/fake-api";
import { pinToday } from "../test/pin-today";
import { renderApp } from "../test/render-app";

pinToday("2026-11-09T12:00:00Z");
const BLOCK = "00000000-0000-4000-8000-000000000038";
const QUADRANT = "00000000-0000-4000-8000-000000000039";
const ratio = (value: number | null) => ({
  value,
  numerator: value === null ? 0 : 24,
  denominator: value === null ? 0 : 2,
  reason: value === null ? "zero_denominator" : null,
});
const totals = {
  counted: 2,
  positive: 1,
  eggs: 24,
  excluded: 1,
  missing_count: 1,
  eggs_per_counted: ratio(12),
  link_filters: { week: "2026-W46" },
};
function dashboard(overrides: Record<string, unknown> = {}) {
  return {
    cutoff: "2026-11-09T12:00:00Z",
    week: "2026-W46",
    partial_week: true,
    hidden_by_qa_count: 0,
    bands: [],
    previous_bands: [],
    totals,
    previous_totals: null,
    blocks: {
      count: 1,
      next: null,
      previous: null,
      results: [
        {
          ...totals,
          block_id: BLOCK,
          block_code: "M-38",
          quadrant_id: BLOCK,
          quadrant_code: "Q-38",
          link_filters: { week: "2026-W46" },
        },
      ],
    },
    trend: [
      {
        ...totals,
        counted: 0,
        positive: 0,
        eggs: 0,
        excluded: 0,
        missing_count: 0,
        eggs_per_counted: ratio(null),
        week: "2026-W45",
        partial_week: false,
        readings: 0,
        link_filters: { week: "2026-W45" },
      },
      { ...totals, week: "2026-W46", partial_week: true, readings: 3 },
    ],
    breakdown: {
      group_by: "quadrant",
      count: 1,
      next: null,
      previous: null,
      results: [
        {
          ...totals,
          group_id: QUADRANT,
          group_code: "Q-38",
          link_filters: { week: "2026-W46", quadrant: QUADRANT },
        },
      ],
    },
    ...overrides,
  };
}
async function openDashboard(
  options: {
    response?: object;
    permissions?: string[];
    path?: string;
    quadrants?: (page: string | null) => object;
    routes?: Parameters<typeof createFakeApi>[0];
  } = {},
) {
  const me = makeMe({
    permissions: options.permissions ?? [
      "analytics.entomology.read",
      "egg_count.read",
      "quadrant.read",
      "reading.read",
    ],
    scope: { centers: { mode: "all", ids: [] }, quadrants: { mode: "all", ids: [] } },
  });
  const emptyChoices = () => Response.json({ count: 0, next: null, previous: null, results: [] });
  const api = createFakeApi({
    "GET /api/v1/me/": Response.json(me),
    "GET /api/v1/dashboards/entomology/": () => Response.json(options.response ?? dashboard()),
    "GET /api/v1/centers/": () =>
      me.permissions.includes("center.read") ? emptyChoices() : apiError(403, "permission_denied"),
    "GET /api/v1/lookups/quadrants/": ({ path }) =>
      me.permissions.some((permission) => ["quadrant.read", "quadrant.lookup"].includes(permission))
        ? options.quadrants
          ? Response.json(
              options.quadrants(new URL(path, "http://localhost").searchParams.get("page")),
            )
          : emptyChoices()
        : apiError(403, "permission_denied"),
    ...options.routes,
  });
  const app = await renderApp({
    path: options.path ?? "/dashboards/entomology",
    fetch: api.fetch,
    language: "en",
  });
  return { api, app };
}

test("W53 requests the organization's current epi week and exposes real lab totals", async () => {
  const { api } = await openDashboard();
  const week = await screen.findByRole("group", { name: "Epi week" });
  expect(week.textContent).toContain("2026-W46");
  expect(week.textContent).toContain("Nov 9");
  expect(week.textContent).toContain("15, 2026");
  const summary = await screen.findByRole("list", { name: "Laboratory summary" });
  expect(
    within(summary)
      .getByRole("link", { name: /Counted egg paddles.*2/ })
      .getAttribute("href"),
  ).toContain("/dashboards/entomology?week=2026-W46&view=table#entomology-blocks");
  expect(
    api.requests.find(({ path }) => path.startsWith("/api/v1/dashboards/entomology/"))?.path,
  ).toContain("week=2026-W46");
  expect(
    screen.getByText(/Partial week · closes Sunday, Nov 15; figures may change\./),
  ).toBeDefined();
  expect(within(summary).getAllByRole("button", { name: /— vs previous epi week$/ })).toHaveLength(
    6,
  );
  expect(within(summary).getAllByText(/^— vs W45/)).toHaveLength(6);
  expect(screen.queryByText(/field count/i)).toBeNull();
});

test("W53 says how many counts quality control hides, and nothing when none", async () => {
  await openDashboard({ response: dashboard({ hidden_by_qa_count: 3 }) });
  expect(await screen.findByText("Counts hidden by quality control: 3")).toBeDefined();
});

test("W53 shows no hidden-count note when nothing is hidden", async () => {
  await openDashboard();
  await screen.findByRole("list", { name: "Laboratory summary" });
  expect(screen.queryByText(/hidden by quality control/)).toBeNull();
});

test("a quadrant on the second names-only page can filter the dashboard by its UUID", async () => {
  const first = Array.from({ length: 100 }, (_, index) => ({
    id: `00000000-0000-4000-8000-${String(index + 1000).padStart(12, "0")}`,
    code: `Q-${String(index).padStart(3, "0")}`,
    center: BLOCK,
    current_version: null,
  }));
  const { api } = await openDashboard({
    quadrants: (page) => ({
      count: 101,
      previous: null,
      next: page === "2" ? null : "/api/v1/lookups/quadrants/?page=2",
      results:
        page === "2" ? [{ id: BLOCK, code: "Q-101", center: BLOCK, current_version: null }] : first,
    }),
  });
  await userEvent.click(await screen.findByRole("combobox", { name: "Quadrant" }));
  await userEvent.click(await screen.findByRole("option", { name: "Q-101" }));
  await waitFor(() => {
    expect(
      api.requests.some(
        ({ path }) =>
          path.startsWith("/api/v1/dashboards/entomology/") && path.includes(`quadrant=${BLOCK}`),
      ),
    ).toBe(true);
  });
});

function blocksSection() {
  const section = document.getElementById("entomology-blocks");
  if (section === null) throw new Error("The block section was not rendered");
  return within(section);
}

test("the keyboard table exposes every block figure as a drill-down link", async () => {
  await openDashboard();
  await screen.findByRole("list", { name: "Laboratory summary" });
  const toggle = blocksSection().getByRole("button", { name: "Show data table" });
  toggle.focus();
  await userEvent.keyboard("{Enter}");
  const table = await screen.findByRole("table", { name: "Laboratory results by block" });
  const row = within(table).getAllByRole("row")[1];
  if (row === undefined) throw new Error("The block row was not rendered");
  const links = within(row).getAllByRole("link");
  expect(links).toHaveLength(5);
  for (const link of links) {
    expect(link.getAttribute("href")).toContain("/dashboards/entomology?");
    expect(link.getAttribute("href")).toContain("peek=M-38");
    expect(link.getAttribute("href")).toContain("week=2026-W46");
    expect(link.getAttribute("href")).not.toContain("block=");
  }
});

test("a total opens its exact block breakdown and keeps the selected cohort in the address", async () => {
  const { app } = await openDashboard();
  const summary = await screen.findByRole("list", { name: "Laboratory summary" });
  await userEvent.click(within(summary).getByRole("link", { name: /Counted egg paddles.*2/ }));
  expect(await screen.findByRole("table", { name: "Laboratory results by block" })).toBeDefined();
  expect(app.router.state.location.search).toEqual({ week: "2026-W46", view: "table" });
  expect(app.router.state.location.hash).toBe("entomology-blocks");
});

test.each([false, true])(
  "missing thresholds expose W62 only to authorized readers: %s",
  async (canRead) => {
    await openDashboard({
      permissions: [
        "analytics.entomology.read",
        ...(canRead ? ["rule_parameter_version.read"] : []),
      ],
    });
    expect(await screen.findByText("No thresholds configured")).toBeDefined();
    expect(Boolean(screen.queryByRole("link", { name: "Review rule parameters" }))).toBe(canRead);
  },
);

test("a zero denominator remains unavailable with its reason, including the empty week", async () => {
  await openDashboard({
    response: dashboard({
      partial_week: false,
      totals: { ...totals, counted: 0, positive: 0, eggs: 0, eggs_per_counted: ratio(null) },
      blocks: { count: 0, next: null, previous: null, results: [] },
    }),
  });
  expect(await screen.findByText("No laboratory results for this week.")).toBeDefined();
  expect(
    screen.getByText("No counted egg paddles; the average cannot be calculated."),
  ).toBeDefined();
  const summary = screen.getByRole("list", { name: "Laboratory summary" });
  expect(within(summary).getByRole("link", { name: /Eggs per counted paddle.*—/ })).toBeDefined();
  expect(screen.queryByText(/Partial week/)).toBeNull();
});

test("changing the visible week resets server paging and Back restores the earlier cohort", async () => {
  const { api, app } = await openDashboard({ path: "/dashboards/entomology?week=2026-W45&page=2" });
  await userEvent.click(await screen.findByRole("button", { name: "Previous week" }));
  expect(app.router.state.location.search).toEqual({ week: "2026-W44" });
  await screen.findByRole("list", { name: "Laboratory summary" });
  expect(
    api.requests.some(({ path }) => path.includes("week=2026-W44") && path.includes("page=1")),
  ).toBe(true);
  app.router.history.back();
  await waitFor(() => {
    expect(screen.getByRole("group", { name: "Epi week" }).textContent).toContain("2026-W45");
  });
  expect(app.router.state.location.search).toEqual({ week: "2026-W45", page: "2" });
});

test("record permissions hide drill-down links while retaining authorized aggregates", async () => {
  const { api } = await openDashboard({ permissions: ["analytics.entomology.read"] });
  const summary = await screen.findByRole("list", { name: "Laboratory summary" });
  expect(within(summary).getAllByRole("link")).toHaveLength(4);
  expect(screen.queryByRole("link", { name: /M-38/ })).toBeNull();
  expect(screen.getByText("The required record permission is unavailable.")).toBeDefined();
  expect(screen.queryByRole("combobox", { name: "Quadrant" })).toBeNull();
  expect(screen.queryByRole("combobox", { name: "Center" })).toBeNull();
  expect(api.requests.some(({ path }) => path.startsWith("/api/v1/lookups/quadrants/"))).toBe(
    false,
  );
  expect(api.requests.some(({ path }) => path.startsWith("/api/v1/centers/"))).toBe(false);
});

test("each KPI compares the same previous epi week, preserving real zero and signed changes", async () => {
  await openDashboard({
    response: dashboard({
      previous_totals: {
        ...totals,
        counted: 1,
        positive: 2,
        eggs: 30,
        excluded: 1,
        missing_count: 0,
        eggs_per_counted: ratio(15),
        link_filters: { week: "2026-W45" },
      },
    }),
  });
  const summary = await screen.findByRole("list", { name: "Laboratory summary" });
  const rows = within(summary).getAllByRole("listitem");
  ["+1", "-1", "-6", "+0", "+1", "-3"].forEach((delta, index) => {
    const row = rows[index];
    if (row === undefined) throw new Error("A KPI was not rendered");
    // Compact on the tile, the full comparison is the delta's accessible name and tooltip.
    expect(row.textContent).toContain(`${delta} vs W45`);
    expect(
      within(row).getByRole("button", {
        name: (name) => name.endsWith(`${delta} vs previous epi week`),
      }),
    ).toBeDefined();
  });
  for (const label of ["Excluded readings", "Without lab count"]) {
    const card = within(summary).getByText(label).closest("li");
    expect(card).not.toBeNull();
    if (card) expect(within(card).queryByRole("link")).toBeNull();
  }
});

test("the heat map writes the same average as its table, with a level beyond color", async () => {
  await openDashboard({ path: "/dashboards/entomology?view=table" });
  const map = await screen.findByRole("list", { name: "Heat map by block" });
  const tile = within(map).getByRole("link", { name: /^M-38/ });
  expect(tile.textContent).toContain("12");
  expect(tile.textContent).toContain("High");
  const table = screen.getByRole("table", { name: "Laboratory results by block" });
  const row = within(table).getAllByRole("row")[1];
  if (row === undefined) throw new Error("The block row was not rendered");
  expect(row.lastElementChild?.textContent).toBe("12");
});

test("the trend keeps empty weeks as gaps, marks the partial week and links each week", async () => {
  const { api } = await openDashboard();
  const section = await screen.findByRole("heading", { name: /Weekly trend/ });
  const trend = section.closest("[id='entomology-trend']");
  if (!(trend instanceof HTMLElement)) throw new Error("The trend section was not rendered");
  await userEvent.click(within(trend).getByRole("button", { name: "Show data table" }));
  const table = within(trend).getByRole("table", { name: "Trend by week" });
  const [, gap, partial] = within(table).getAllByRole("row");
  if (!gap || !partial) throw new Error("The trend rows were not rendered");
  expect(gap.textContent).toContain("No readings this week.");
  expect(within(gap).queryAllByRole("link")).toHaveLength(0);
  expect(partial.textContent).toContain("Partial week: figures may change.");
  expect(within(partial).getAllByRole("link")[0]?.getAttribute("href")).toContain("week=2026-W46");
  const request = api.requests.find(({ path }) =>
    path.startsWith("/api/v1/dashboards/entomology/"),
  );
  expect(request?.path).toContain("weeks=8");
});

test.each([false, true])(
  "the breakdown offers centers only with center.read from /me: %s",
  async (canReadCenters) => {
    const { api, app } = await openDashboard({
      permissions: [
        "analytics.entomology.read",
        "quadrant.read",
        ...(canReadCenters ? ["center.read"] : []),
      ],
    });
    await screen.findByRole("heading", { name: /by quadrant/ });
    const toggle = screen.queryByRole("radiogroup", { name: "Break down by" });
    expect(Boolean(toggle)).toBe(canReadCenters);
    if (!toggle) return;
    await userEvent.click(within(toggle).getByRole("radio", { name: "Center" }));
    expect(app.router.state.location.search).toMatchObject({ group_by: "center" });
    await waitFor(() => {
      expect(api.requests.some(({ path }) => path.includes("group_by=center"))).toBe(true);
    });
  },
);

test("a block opens the side panel over the dashboard, which keeps its filters", async () => {
  const point = { id: BLOCK, code: "OV-38", block: BLOCK, block_code: "M-38" };
  const block = { id: BLOCK, code: "M-38", quadrant: QUADRANT };
  const page = (results: object[]) =>
    Response.json({ count: results.length, next: null, previous: null, results });
  const { app } = await openDashboard({
    path: `/dashboards/entomology?week=2026-W46&quadrant=${QUADRANT}`,
    routes: {
      "GET /api/v1/blocks/": () => page([block]),
      "GET /api/v1/sampling-points/": () => page([point]),
    },
  });
  const map = await screen.findByRole("list", { name: "Heat map by block" });
  await userEvent.click(within(map).getByRole("link", { name: /^M-38/ }));
  const panel = await screen.findByRole("dialog");
  expect(within(panel).getByText("M-38")).toBeDefined();
  const pointLink = await within(panel).findByRole("link", { name: "OV-38" });
  expect(pointLink.getAttribute("href")).toContain("peek=M-38");
  expect(pointLink.getAttribute("href")).toContain("point=OV-38");
  expect(app.router.state.location.search).toMatchObject({ quadrant: QUADRANT, peek: "M-38" });
  expect(screen.getByRole("list", { name: "Laboratory summary" })).toBeDefined();
});

test("the lab IPO stays unavailable and marked pending until its formula is confirmed", async () => {
  await openDashboard();
  const missing = await screen.findByRole("list", { name: "Figures without a value" });
  expect(within(missing).getByText("Lab IPO")).toBeDefined();
  expect(within(missing).getByText("—")).toBeDefined();
});
