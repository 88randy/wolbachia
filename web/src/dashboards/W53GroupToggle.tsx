import { useTranslation } from "react-i18next";
import { GROUP_LABELS } from "./w53-labels";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import type { W53Filters, W53Group } from "./w53-state";

interface W53GroupToggleProps {
  filters: W53Filters;
  /** Dimensions the profile may break down by (from `/me`). */
  options: readonly W53Group[];
  change: (next: W53Filters) => void;
}

/** Quadrant or center: a new dimension starts the breakdown on its first page. */
export function W53GroupToggle({ filters, options, change }: W53GroupToggleProps) {
  const { t } = useTranslation();
  if (options.length < 2) return null;
  return (
    <ToggleGroup
      type="single"
      value={filters.groupBy}
      onValueChange={(next) => {
        const group = options.find((option) => option === next);
        if (group) change({ ...filters, groupBy: group, breakdownPage: 1 });
      }}
      aria-label={t("analytics.w53.breakdownBy")}
    >
      {options.map((option) => (
        <ToggleGroupItem key={option} value={option} size="sm" className="px-3">
          {t(GROUP_LABELS[option])}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}
