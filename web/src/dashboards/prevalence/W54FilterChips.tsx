import { useTranslation } from "react-i18next";
import { W53FilterChip } from "../W53FilterChip";
import type { DashboardFilters } from "../dashboard-filters";
import type { useW53Choices } from "../use-w53-choices";

const KEYS = ["center", "quadrant"] as const;
/** Removing the center also removes its quadrant. */
const REMOVE = { center: { center: "", quadrant: "" }, quadrant: { quadrant: "" } } as const;

interface W54FilterChipsProps {
  filters: DashboardFilters;
  choices: ReturnType<typeof useW53Choices>;
  set: (patch: Partial<DashboardFilters>) => void;
}

export function W54FilterChips({ filters, choices, set }: W54FilterChipsProps) {
  const { t } = useTranslation();
  return (
    <div
      role="group"
      aria-label={t("analytics.filters.active")}
      className="flex flex-wrap items-center gap-2"
    >
      {KEYS.filter((key) => filters[key]).map((key) => (
        <W53FilterChip
          key={key}
          dimension={t(`analytics.filters.${key}`)}
          value={filters[key]}
          options={choices[key === "center" ? "centers" : "quadrants"]}
          onRemove={() => {
            set(REMOVE[key]);
          }}
        />
      ))}
    </div>
  );
}
