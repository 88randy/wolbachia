import { screen, within } from "@testing-library/react";
import { expect, test } from "vitest";
import { createFakeApi, makeMe } from "../test/fake-api";
import { pinToday } from "../test/pin-today";
import { renderApp } from "../test/render-app";

pinToday();

const emptyChoices = () => Response.json({ count: 0, next: null, previous: null, results: [] });

test("W55 identifies unavailable metric contracts and does not invent incident source links", async () => {
  const api = createFakeApi({
    "GET /api/v1/me/": Response.json(makeMe({ permissions: ["analytics.operations.read"] })),
    "GET /api/v1/centers/": emptyChoices,
    "GET /api/v1/lookups/quadrants/": emptyChoices,
    "GET /api/v1/analytics/operations/": Response.json({
      cutoff: "2026-11-09T12:00:00Z",
      filters: { date_from: "2026-10-13", date_to: "2026-11-09", granularity: "week" },
      indicators: [
        {
          key: "incidents_open",
          label: { code: "analytics.indicator.incidents_open", params: {} },
          value: 5,
          unit: "count",
        },
      ],
      charts: [],
      notes: [],
    }),
  });
  await renderApp({ path: "/dashboards/operations", fetch: api.fetch, language: "en" });
  expect(
    await screen.findByText(/fleet, supplies, synchronization and exact source-list links/),
  ).toBeDefined();
  const summary = await screen.findByRole("list", { name: "Operations indicators" });
  expect(within(summary).getByText("5")).toBeDefined();
  expect(within(summary).queryByRole("link")).toBeNull();
});

test("W56 labels missing comparison provenance while preserving the existing view", async () => {
  const api = createFakeApi({
    "GET /api/v1/me/": Response.json(makeMe({ permissions: ["analytics.operations.read"] })),
    "GET /api/v1/analytics/comparison/": Response.json({
      cutoff: "2026-11-09T12:00:00Z",
      indicator: "coverage",
      group_by: "quadrant",
      unit: "percent",
      date_from: "2026-10-13",
      date_to: "2026-11-09",
      previous_from: "2026-09-15",
      previous_to: "2026-10-12",
      rows: [],
    }),
  });
  await renderApp({ path: "/dashboards/comparison", fetch: api.fetch, language: "en" });
  expect(await screen.findByText(/Some comparison details are unavailable/)).toBeDefined();
  expect(await screen.findByText("There is no data to compare in this period.")).toBeDefined();
});
