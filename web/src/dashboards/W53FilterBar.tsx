import { useTranslation } from "react-i18next";
import { useW53Choices } from "./use-w53-choices";
import type { W53Filters } from "./w53-state";
import { W53LocationFilters } from "./W53LocationFilters";
import { W53FilterChips } from "./W53FilterChips";
import { W53WeekFilter } from "./W53WeekFilter";

interface W53FilterBarProps {
  filters: W53Filters;
  onChange: (next: W53Filters) => void;
}

export function W53FilterBar({ filters, onChange }: W53FilterBarProps) {
  const { t } = useTranslation();
  const choices = useW53Choices(filters.center);
  const set = (patch: Partial<W53Filters>) => {
    onChange({ ...filters, ...patch, page: 1 });
  };
  return (
    <section
      aria-label={t("analytics.filters.label")}
      className="flex flex-col gap-4 rounded-2xl border border-line bg-surface p-4 shadow-card"
    >
      <W53WeekFilter
        week={filters.week}
        onChange={(week) => {
          set({ week });
        }}
      />
      <W53LocationFilters filters={filters} choices={choices} set={set} />
      <W53FilterChips
        filters={filters}
        centers={choices.centers}
        quadrants={choices.quadrants}
        onChange={onChange}
      />
    </section>
  );
}
