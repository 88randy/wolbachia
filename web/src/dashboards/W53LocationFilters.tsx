import { useTranslation } from "react-i18next";
import { W53ChoiceField } from "./W53ChoiceField";
import type { useW53Choices } from "./use-w53-choices";
import type { W53Filters } from "./w53-state";

interface W53LocationFiltersProps {
  filters: W53Filters;
  choices: ReturnType<typeof useW53Choices>;
  set: (patch: Partial<W53Filters>) => void;
}

function locationFields({ choices, set }: Omit<W53LocationFiltersProps, "filters">) {
  return [
    {
      key: "center",
      label: "analytics.filters.center",
      options: choices.centers,
      visible: choices.canReadCenters,
      onChange: (center: string) => {
        set({ center, quadrant: "" });
      },
    },
    {
      key: "quadrant",
      label: "analytics.filters.quadrant",
      options: choices.quadrants,
      visible: choices.canReadQuadrants,
      onChange: (quadrant: string) => {
        set({ quadrant });
      },
    },
  ] as const;
}

export function W53LocationFilters({ filters, choices, set }: W53LocationFiltersProps) {
  const { t } = useTranslation();
  const fields = locationFields({ choices, set });
  return (
    <div className="flex flex-wrap items-end gap-2">
      {fields
        .filter((field) => field.visible)
        .map((field) => (
          <W53ChoiceField
            key={field.key}
            id={`w53-${field.key}`}
            label={t(field.label)}
            value={filters[field.key]}
            options={field.options}
            onChange={field.onChange}
          />
        ))}
    </div>
  );
}
