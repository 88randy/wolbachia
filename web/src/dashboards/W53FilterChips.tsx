import { useTranslation } from "react-i18next";
import { Button } from "../ui/Button";
import type { SelectMenuOption } from "../ui/SelectMenu";
import type { W53Filters } from "./w53-state";
import { W53FilterChip } from "./W53FilterChip";

interface W53FilterChipsProps {
  filters: W53Filters;
  centers: readonly SelectMenuOption[];
  quadrants: readonly SelectMenuOption[];
  onChange: (filters: W53Filters) => void;
}

export function W53FilterChips({ filters, centers, quadrants, onChange }: W53FilterChipsProps) {
  const { t } = useTranslation();
  const clear = () => {
    onChange({ ...filters, center: "", quadrant: "", page: 1, breakdownPage: 1 });
  };
  const clearQuadrant = () => {
    onChange({ ...filters, quadrant: "", page: 1, breakdownPage: 1 });
  };
  if (!filters.center && !filters.quadrant) return null;
  return (
    <div
      role="group"
      aria-label={t("analytics.filters.active")}
      className="flex flex-wrap items-center gap-2"
    >
      <W53FilterChip value={filters.center} options={centers} onRemove={clear} />
      <W53FilterChip value={filters.quadrant} options={quadrants} onRemove={clearQuadrant} />
      <Button size="sm" variant="tertiary" onClick={clear}>
        {t("analytics.filters.clear")}
      </Button>
    </div>
  );
}
