/* eslint-disable max-lines-per-function -- presentational JSX of a dashboard; splitting it into one-use fragments would hurt readability. */
import { useTranslation } from "react-i18next";
import { W53FilterChip } from "../W53FilterChip";
import type { DashboardFilters } from "../dashboard-filters";
import type { useW53Choices } from "../use-w53-choices";

export function W54FilterChips({
  filters,
  choices,
  set,
}: {
  filters: DashboardFilters;
  choices: ReturnType<typeof useW53Choices>;
  set: (patch: Partial<DashboardFilters>) => void;
}) {
  const { t } = useTranslation();
  return (
    <div
      role="group"
      aria-label={t("analytics.filters.active")}
      className="flex flex-wrap items-center gap-2"
    >
      {(["center", "quadrant"] as const)
        .filter((key) => filters[key])
        .map((key) => (
          <W53FilterChip
            key={key}
            dimension={t(`analytics.filters.${key}`)}
            value={filters[key]}
            options={choices[key === "center" ? "centers" : "quadrants"]}
            onRemove={() => {
              set(key === "center" ? { center: "", quadrant: "" } : { quadrant: "" });
            }}
          />
        ))}
    </div>
  );
}
