import { screen, within } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import { createFakeApi, makeMe } from "../../test/fake-api";
import { pinToday } from "../../test/pin-today";
import { renderApp } from "../../test/render-app";

pinToday("2026-11-09T12:00:00Z");
const CENTER = "00000000-0000-4000-8000-000000000453";

function row(id: string, quadrant: string, value: number | null) {
  return {
    id,
    center_id: CENTER,
    center_name: "Centro Norte",
    quadrant_id: CENTER,
    quadrant_code: quadrant,
    numerator: 3,
    denominator: 8,
    value,
    previous_value: null,
    delta: value === null ? null : 2.5,
  };
}

test("the laboratory chart and its table carry the same values; a null value stays in the table", async () => {
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue(
    new DOMRect(0, 0, 640, 120),
  );
  const api = createFakeApi({
    "GET /api/v1/me/": Response.json(makeMe({ permissions: ["analytics.entomology.read"] })),
    "GET /api/v1/analytics/comparison/": Response.json({
      cutoff: "2026-11-09T12:00:00Z",
      indicator: "positive_index",
      group_by: "quadrant",
      unit: "percent",
      date_from: "2026-10-13",
      date_to: "2026-11-09",
      previous_from: "2026-09-15",
      previous_to: "2026-10-12",
      rows: [row("a", "Q-1", 37.5), row("b", "Q-2", null)],
    }),
  });
  await renderApp({ path: "/dashboards/comparison/laboratory", fetch: api.fetch, language: "en" });
  const table = await screen.findByRole("table", { name: "Comparison" });
  const [, first = "", second = ""] = within(table)
    .getAllByRole("row")
    .map((tableRow) => tableRow.textContent);
  expect(first).toContain("Q-1");
  expect(first).toContain("37.5");
  expect(second).toContain("Q-2");
  const chart = screen.getByRole("img", { name: /by quadrant/ });
  expect(
    await within(chart).findAllByText(
      (_, node) => node?.textContent.replace(/\s/g, "") === "37.5%",
    ),
  ).not.toHaveLength(0);
  // Rows without a value are not drawn; the table still lists them.
  expect(within(chart).queryByText(/Q-2/)).toBeNull();
});
