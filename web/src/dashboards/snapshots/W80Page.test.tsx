import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, test } from "vitest";
import { apiError, createFakeApi, makeMe } from "../../test/fake-api";
import type { FakeApiRoutes } from "../../test/fake-api";
import { renderApp } from "../../test/render-app";
import type { MetricSnapshot } from "./snapshot-query";

const SNAPSHOTS = "/api/v1/metric-snapshots/";
const READ = "analytics.snapshot.read";
const FREEZE = "analytics.snapshot.freeze";
const ID_1 = "00000000-0000-4000-8000-000000000081";
const ID_2 = "00000000-0000-4000-8000-000000000082";
const ID_3 = "00000000-0000-4000-8000-000000000083";

function snapshot(patch: Partial<MetricSnapshot> = {}): MetricSnapshot {
  return {
    id: ID_1,
    metric: "prevalence",
    center: null,
    quadrant: null,
    epi_year: 2026,
    epi_week: 12,
    epi_convention: "iso",
    numerator: 5,
    denominator: 40,
    exclusions: { pending: 2, inconclusive: 1 },
    value: 12.5,
    reason: "",
    protocol_version: "OP10-v1",
    partial: false,
    cutoff: "2026-03-23T18:00:00Z",
    revision: 1,
    created_by: null,
    created_at: "2026-03-23T18:00:00Z",
    ...patch,
  };
}

const ROWS = [
  snapshot({ id: ID_2, revision: 2, value: 14, numerator: 6 }),
  snapshot({ id: ID_1, revision: 1 }),
  snapshot({
    id: ID_3,
    metric: "icp",
    value: null,
    reason: "protocol_not_verified",
    numerator: 3,
    denominator: 0,
  }),
];

const EMPTY_PAGE = { count: 0, next: null, previous: null, results: [] };

function pageOf(rows: MetricSnapshot[]) {
  return Response.json({ count: rows.length, next: null, previous: null, results: rows });
}

async function openSnapshots(
  options: { rows?: MetricSnapshot[]; permissions?: string[]; path?: string } = {},
  routes: FakeApiRoutes = {},
) {
  const api = createFakeApi({
    "GET /api/v1/me/": Response.json(
      makeMe({ permissions: options.permissions ?? [READ, FREEZE] }),
    ),
    [`GET ${SNAPSHOTS}`]: pageOf(options.rows ?? ROWS),
    "GET /api/v1/centers/": Response.json(EMPTY_PAGE),
    "GET /api/v1/lookups/quadrants/": Response.json(EMPTY_PAGE),
    ...routes,
  });
  await renderApp({ path: options.path ?? "/dashboards/snapshots", fetch: api.fetch });
  return api;
}

const TABLE = "Cifras congeladas";

describe("W80 frozen figures list", () => {
  test("shows each revision of a week side by side and the stored value", async () => {
    await openSnapshots();
    const table = await screen.findByRole("table", { name: TABLE });
    const rows = within(table).getAllByRole("row").slice(1);
    expect(rows).toHaveLength(3);
    expect(within(rows[0] as HTMLElement).getByText("14 %")).toBeDefined();
    expect(within(rows[1] as HTMLElement).getByText("12.5 %")).toBeDefined();
    expect(within(table).getAllByText("2026-W12")).toHaveLength(3);
  });

  test("a figure with no value reads Pendiente with its reason, never a number", async () => {
    await openSnapshots();
    const table = await screen.findByRole("table", { name: TABLE });
    const row = within(table).getAllByRole("row")[3] as HTMLElement;
    expect(within(row).getByText("Pendiente")).toBeDefined();
    expect(within(row).getByText(/La fórmula de esta cifra aún no está verificada/)).toBeDefined();
    expect(within(row).queryByText(/^0/)).toBeNull();
  });

  test("the quick view links the counts to the records of that week", async () => {
    await openSnapshots({}, {});
    const table = await screen.findByRole("table", { name: TABLE });
    await userEvent.click(
      within(table).getAllByRole("link", { name: "2026-W12" })[0] as HTMLElement,
    );
    const panel = await screen.findByRole("dialog");
    const numerator = within(panel).getByRole("link", { name: "6" });
    expect(numerator.getAttribute("href")).toContain("/dashboards/prevalence/samples");
    expect(numerator.getAttribute("href")).toContain("date_from=2026-03-16");
    expect(numerator.getAttribute("href")).toContain("date_to=2026-03-22");
    expect(within(panel).getByText("OP10-v1")).toBeDefined();
    expect(within(panel).getByText("3")).toBeDefined();
  });

  test("filters and paging go to the server through the query string", async () => {
    const api = await openSnapshots({
      path: "/dashboards/snapshots?metric=prevalence&epi_year=2026",
    });
    await screen.findByRole("table", { name: TABLE });
    const list = api.requests.find((item) => item.path.startsWith(SNAPSHOTS));
    expect(list?.path).toContain("metric=prevalence");
    expect(list?.path).toContain("epi_year=2026");
    expect(list?.path).toContain("page_size=25");
  });
});

describe("W80 permissions", () => {
  test("without the freeze permission the freeze action is hidden", async () => {
    await openSnapshots({ permissions: [READ] });
    await screen.findByRole("table", { name: TABLE });
    expect(screen.queryByRole("button", { name: "Congelar cifra" })).toBeNull();
  });

  test("without the read permission the list is not shown and not requested", async () => {
    const api = await openSnapshots({ permissions: [FREEZE] });
    await waitFor(() => {
      expect(api.requests.some((item) => item.path.startsWith("/api/v1/me/"))).toBe(true);
    });
    expect(screen.queryByRole("table", { name: TABLE })).toBeNull();
    expect(api.requests.some((item) => item.path.startsWith(SNAPSHOTS))).toBe(false);
  });
});

async function fillFreezeForm(panel: HTMLElement) {
  await userEvent.click(within(panel).getByRole("combobox", { name: "Cifra" }));
  await userEvent.click(await screen.findByRole("option", { name: "Prevalencia de Wolbachia" }));
  await userEvent.type(within(panel).getByRole("textbox", { name: "Año epidemiológico" }), "2026");
  await userEvent.type(within(panel).getByRole("textbox", { name: "Semana epidemiológica" }), "12");
}

describe("W80 freeze", () => {
  test("an empty form names the missing fields and sends nothing", async () => {
    const api = await openSnapshots();
    await userEvent.click(await screen.findByRole("button", { name: "Congelar cifra" }));
    const panel = await screen.findByRole("dialog");
    await userEvent.click(within(panel).getByRole("button", { name: "Congelar cifra" }));
    expect((await within(panel).findAllByText("Este dato es obligatorio.")).length).toBe(3);
    expect(api.requests.filter((item) => item.method === "POST")).toHaveLength(0);
  });

  test("freezes with the chosen week and sends no area as null", async () => {
    const created = snapshot({ id: ID_3, revision: 3 });
    const api = await openSnapshots(
      {},
      { [`POST ${SNAPSHOTS}`]: Response.json(created, { status: 201 }) },
    );
    await userEvent.click(await screen.findByRole("button", { name: "Congelar cifra" }));
    const panel = await screen.findByRole("dialog");
    await fillFreezeForm(panel);
    await userEvent.click(within(panel).getByRole("button", { name: "Congelar cifra" }));
    await waitFor(() => {
      expect(api.requests.find((item) => item.method === "POST")?.body).toEqual({
        metric: "prevalence",
        center: null,
        quadrant: null,
        epi_year: 2026,
        epi_week: 12,
      });
    });
    expect(await screen.findByText("Cifra congelada: revisión 3.")).toBeDefined();
  });

  test("a busy organization (429) keeps the draft and the retry succeeds", async () => {
    let calls = 0;
    const api = await openSnapshots(
      {},
      {
        [`POST ${SNAPSHOTS}`]: () => {
          calls += 1;
          return calls === 1
            ? apiError(429, "administration_in_progress")
            : Response.json(snapshot({ id: ID_3, revision: 3 }), { status: 201 });
        },
      },
    );
    await userEvent.click(await screen.findByRole("button", { name: "Congelar cifra" }));
    const panel = await screen.findByRole("dialog");
    await fillFreezeForm(panel);
    await userEvent.click(within(panel).getByRole("button", { name: "Congelar cifra" }));
    expect(await within(panel).findByText(/vuelve a intentarlo en unos segundos/)).toBeDefined();
    expect(within(panel).getByRole("textbox", { name: "Año epidemiológico" })).toHaveProperty(
      "value",
      "2026",
    );
    await userEvent.click(within(panel).getByRole("button", { name: "Congelar cifra" }));
    expect(await screen.findByText("Cifra congelada: revisión 3.")).toBeDefined();
    expect(api.requests.filter((item) => item.method === "POST")).toHaveLength(2);
  });
});
