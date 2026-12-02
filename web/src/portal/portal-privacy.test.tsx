import { screen } from "@testing-library/react";
import { describe, expect, test } from "vitest";
import { renderWithI18n } from "../test/render-with-i18n";
import { ChartDataTable } from "@/components/kit/ChartDataTable";
import type { WeekRow, Zone } from "./portal-data";
import { usePortalWeekTable, usePortalZoneTable } from "./use-portal-tables";
import { readHome, readMap, readTrends } from "./portal-data";
import { levelOf } from "./zone-levels";
import { weeksCsv } from "./weeks-csv";

function Tables({ weeks, zones }: { weeks: readonly WeekRow[]; zones: readonly Zone[] }) {
  return (
    <>
      <ChartDataTable title="weeks" defaultOpen {...usePortalWeekTable(weeks)} />
      <ChartDataTable title="zones" defaultOpen {...usePortalZoneTable(zones)} />
    </>
  );
}

const geometry = {
  type: "Polygon",
  coordinates: [
    [
      [0, 0],
      [1, 0],
      [0, 0],
    ],
  ],
};

describe("public figures preserve disclosure suppression", () => {
  test("one hidden quadrant suppresses the whole displayed week in either row order", () => {
    const rows = [
      { week_start: "2026-02-02", releases: null, quantity: null, suppressed: true },
      { week_start: "2026-02-02", releases: 12, quantity: 120, suppressed: false },
    ];
    for (const ordered of [rows, [...rows].reverse()]) {
      expect(readTrends({ rows: ordered }).weeks).toEqual([
        { weekStart: "2026-02-02", releases: null, quantity: null, suppressed: true },
      ]);
    }
  });

  test("home distinguishes protected figures from a zero and from no data", () => {
    const home = readHome({
      indicators: {
        values: { releases_total: null, readings_total: 0, egg_positivity: null },
        suppressed: { releases_total: true, readings_total: false, egg_positivity: false },
      },
    });
    expect(home.values).toEqual({ releases_total: null, readings_total: 0, egg_positivity: null });
    expect(home.suppressed).toEqual({
      releases_total: true,
      readings_total: false,
      egg_positivity: false,
    });
  });

  test("protected coverage has its own map level rather than no releases", () => {
    const { zones } = readMap({
      areas: [{ area_code: "Q1", releases: null, suppressed: true, geometry }],
    });
    expect(zones[0]?.releases).toBeNull();
    expect(levelOf(zones[0]?.releases ?? null, 12)).toBe("suppressed");
    expect(levelOf(0, 12)).toBe("none");
  });

  test("the weekly and map tables say protected instead of displaying zero", async () => {
    const { weeks } = readTrends({
      rows: [{ week_start: "2026-02-02", releases: null, quantity: null, suppressed: true }],
    });
    const { zones } = readMap({
      areas: [{ area_code: "Q1", releases: null, suppressed: true, geometry }],
    });
    await renderWithI18n(<Tables weeks={weeks} zones={zones} />);
    expect(screen.getAllByText("Dato protegido").length).toBeGreaterThanOrEqual(3);
    expect(screen.queryByText("0")).toBeNull();
  });

  test("CSV retains the protected state and a measured zero remains zero", () => {
    const content = weeksCsv(
      [
        { weekStart: "2026-02-02", releases: null, quantity: null, suppressed: true },
        { weekStart: "2026-02-09", releases: 0, quantity: 0, suppressed: false },
      ],
      {
        week: "Week",
        releases: "Releases",
        quantity: "Quantity",
        suppressed: "Protected",
        noData: "No data",
      },
    );
    expect(content).toContain('"2026-02-02","Protected","Protected"');
    expect(content).toContain('"2026-02-09","0","0"');
    expect(content).not.toContain("null");
  });
});
