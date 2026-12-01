import { useTranslation } from "react-i18next";
import { GRANULARITIES, PERIODS } from "../dashboard-filters";
import type { DashboardFilters, Granularity, Period } from "../dashboard-filters";
import { useW53Choices } from "../use-w53-choices";
import { W54_PERIOD } from "./use-w54-page";

function periodActions(set: (patch: Partial<DashboardFilters>) => void) {
  return {
    period: (value: string) => {
      set({ period: PERIODS.find((period) => period === value) ?? W54_PERIOD });
    },
    granularity: (value: string) => {
      set({ granularity: value === "day" ? "day" : "week" });
    },
    center: (value: string) => {
      set({ center: value, quadrant: "" });
    },
    quadrant: (value: string) => {
      set({ quadrant: value });
    },
  };
}

type PeriodLabel = `analytics.period.${Period}` | `analytics.granularity.${Granularity}`;

function periodFields(translate: (key: PeriodLabel) => string) {
  return [
    {
      key: "period",
      visible: true,
      options: PERIODS.map((value) => ({ value, label: translate(`analytics.period.${value}`) })),
    },
    {
      key: "granularity",
      visible: true,
      options: GRANULARITIES.map((value) => ({
        value,
        label: translate(`analytics.granularity.${value}`),
      })),
    },
  ] as const;
}

const isFiltered = (filters: DashboardFilters) =>
  filters.period !== W54_PERIOD ||
  filters.granularity !== "week" ||
  filters.center !== "" ||
  filters.quadrant !== "";

export function useW54FilterFields(
  filters: DashboardFilters,
  change: (next: DashboardFilters) => void,
) {
  const { t } = useTranslation();
  const choices = useW53Choices(filters.center);
  const set = (patch: Partial<DashboardFilters>) => {
    change({ ...filters, ...patch });
  };
  const actions = periodActions(set);
  const fields = [
    ...periodFields(t),
    { key: "center", visible: choices.canReadCenters, options: choices.centers },
    { key: "quadrant", visible: choices.canReadQuadrants, options: choices.quadrants },
  ] as const;
  const visibleFields = fields
    .filter((field) => field.visible)
    .map((field) => ({
      ...field,
      label: t(`analytics.filters.${field.key}`),
      value: filters[field.key],
      onChange: actions[field.key],
    }));
  const clear = () => {
    change({ period: W54_PERIOD, granularity: "week", center: "", quadrant: "" });
  };
  return { choices, set, clear, hasActiveFilters: isFiltered(filters), fields: visibleFields };
}
