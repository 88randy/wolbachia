import { useTranslation } from "react-i18next";
import type { ChartTableData } from "@/components/kit/ChartDataTable";
import { LevelSwatch } from "./PortalMapLegend";
import type { WeekRow, Zone } from "./portal-data";
import { usePortalFormat } from "./use-portal-format";
import { levelOf, maxReleases } from "./zone-levels";

/** A protected (small-number) value says so; a missing one says "no data"; zero stays zero. */
function usePortalValue() {
  const { t } = useTranslation();
  const format = usePortalFormat();
  return (suppressed: boolean, value: number | null) => {
    if (suppressed) return t("portal.state.suppressed");
    return value === null ? t("portal.card.noData") : format.number(value);
  };
}

/** The releases chart as a table: the same numbers, week by week. */
export function usePortalWeekTable(weeks: readonly WeekRow[]): ChartTableData {
  const { t } = useTranslation();
  const format = usePortalFormat();
  const value = usePortalValue();
  return {
    columns: [
      { key: "week", label: t("portal.trends.week") },
      { key: "releases", label: t("portal.trends.releases"), numeric: true },
      { key: "quantity", label: t("portal.trends.quantity"), numeric: true },
    ],
    rows: weeks.map((week) => ({
      key: week.weekStart,
      cells: {
        week: format.date(week.weekStart),
        releases: value(week.suppressed, week.releases),
        quantity: value(week.suppressed, week.quantity),
      },
    })),
  };
}

/** The map as a table: every zone with its releases and its level in words. */
export function usePortalZoneTable(zones: readonly Zone[]): ChartTableData {
  const { t } = useTranslation();
  const value = usePortalValue();
  const max = maxReleases(zones);
  return {
    columns: [
      { key: "zone", label: t("portal.map.zone") },
      { key: "releases", label: t("portal.map.releases"), numeric: true },
      { key: "level", label: t("portal.map.level") },
    ],
    rows: zones.map((zone) => {
      const level = levelOf(zone.releases, max);
      return {
        key: zone.code,
        cells: {
          zone: zone.code,
          releases: value(zone.suppressed, zone.releases),
          level: (
            <span className="inline-flex items-center gap-2">
              <LevelSwatch level={level} />
              {t(level === "suppressed" ? "portal.state.suppressed" : `portal.map.level.${level}`)}
            </span>
          ),
        },
      };
    }),
  };
}
