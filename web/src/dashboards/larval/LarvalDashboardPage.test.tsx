import { screen, within } from "@testing-library/react";
import { describe, expect, test } from "vitest";
import { createFakeApi, makeMe } from "../../test/fake-api";
import { renderApp } from "../../test/render-app";
import type { LarvalDashboard, LarvalFigure } from "./larval-dashboard-query";

const FILTERS = { date_from: "2026-11-02", date_to: "2026-11-29" };

function figure(patch: Partial<LarvalFigure> = {}): LarvalFigure {
  return {
    value: 10,
    unit: "percent",
    numerator: 5,
    denominator: 50,
    n: 12,
    reason: null,
    protocol: "op08-historical-v1",
    partial: false,
    cutoff: "2026-11-29T12:00:00Z",
    link_filters: FILTERS,
    ...patch,
  };
}

const PENDING = figure({ value: null, reason: "protocol_not_verified" });
const FIGURES: LarvalDashboard["figures"] = {
  ipp: figure({ value: 24, unit: "pupae_per_100_houses", numerator: 12 }),
  icpp: figure({ value: 6, numerator: 3 }),
  icp: PENDING,
  irp: figure({ value: null, reason: "zero_denominator", denominator: 0, numerator: 0 }),
  breteau: PENDING,
};

const DASHBOARD: LarvalDashboard = {
  cutoff: "2026-11-29T12:00:00Z",
  filters: {} as LarvalDashboard["filters"],
  module: { enabled: true, adopted_metrics: ["ipp", "icpp"] },
  surveys: 12,
  voided: 2,
  figures: FIGURES,
  series: [
    { period: "2026-11-02", epi_week: "2026-W45", surveys: 5, figures: FIGURES },
    { period: "2026-11-09", epi_week: "2026-W46", surveys: 7, figures: FIGURES },
  ],
};

async function openDashboard() {
  const api = createFakeApi({
    "GET /api/v1/me/": Response.json(makeMe({ permissions: ["larval_survey.read"] })),
    "GET /api/v1/dashboards/larval/": Response.json(DASHBOARD),
  });
  await renderApp({ path: "/dashboards/larval", fetch: api.fetch });
  return api;
}

describe("larval dashboard", () => {
  test("shows each index as the API sent it: a number, not verified or no base", async () => {
    await openDashboard();
    const figures = await screen.findByRole("list", { name: "Índices larvarios del periodo" });
    expect(within(figures).getAllByRole("listitem")).toHaveLength(5);
    expect(within(figures).getByText("24")).toBeDefined();
    expect(within(figures).getAllByText(/Sin verificar/)).toHaveLength(2);
    expect(within(figures).getByText(/Sin base/)).toBeDefined();
  });

  test("every figure and count links to the surveys behind it with the API's filters", async () => {
    await openDashboard();
    const figures = await screen.findByRole("list", { name: "Índices larvarios del periodo" });
    for (const link of within(figures).getAllByRole("link")) {
      expect(link.getAttribute("href")).toContain("/lab/larval-surveys");
      expect(link.getAttribute("href")).toContain("date_from=2026-11-02");
    }
    const voided = screen.getByRole("link", { name: /Anuladas: 2/ });
    expect(voided.getAttribute("href")).toContain("include_voided=true");
    expect(screen.getByRole("link", { name: /Encuestas vigentes: 12/ })).toBeDefined();
  });

  test("the series has an equivalent data table with the same rows and states", async () => {
    await openDashboard();
    const table = await screen.findByRole("table", { name: "Índices por periodo" });
    const rows = within(table).getAllByRole("row");
    expect(rows).toHaveLength(3);
    expect(within(rows[1] as HTMLElement).getByText("2026-W45")).toBeDefined();
    expect(within(rows[2] as HTMLElement).getAllByText(/Sin verificar/)).toHaveLength(2);
  });

  test("asks for the period with the shared filters and weekly granularity", async () => {
    const api = await openDashboard();
    await screen.findByRole("table", { name: "Índices por periodo" });
    const request = api.requests.find((item) => item.path.startsWith("/api/v1/dashboards/larval/"));
    expect(request?.path).toContain("granularity=week");
    expect(request?.path).toContain("date_from=");
  });
});
