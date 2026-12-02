import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Toolbar } from "@/components/kit/Toolbar";
import { Button } from "../../ui/Button";
import { W53ChoiceField } from "../W53ChoiceField";
import type { useW54Page } from "./use-w54-page";
import { useW54FilterFields } from "./use-w54-filter-fields";
import type { FilterFieldsOptions } from "./use-w54-filter-fields";
import { W54FilterChips } from "./W54FilterChips";

type W54FilterBarProps = Pick<ReturnType<typeof useW54Page>, "filters" | "change"> & {
  options?: FilterFieldsOptions;
  /** Screen controls that lead the same row (W56: metric and grouping). */
  leading?: ReactNode;
};

/** W54, W55 and W56 filters in one toolbar row: fields, active chips and "Limpiar". */
export function W54FilterBar({ filters, change, options, leading }: W54FilterBarProps) {
  const { t } = useTranslation();
  const state = useW54FilterFields(filters, change, options);
  const fields = state.fields.map(({ key, label, value, options: choices, onChange }) => (
    <W53ChoiceField key={key} id={`w54-${key}`} {...{ label, value, onChange }} options={choices} />
  ));
  const clear = state.hasActiveFilters && (
    <Button variant="tertiary" size="sm" onClick={state.clear}>
      {t("analytics.filters.clear")}
    </Button>
  );
  return (
    <section aria-label={t("analytics.filters.label")} className="min-w-0">
      <Toolbar
        start={
          <>
            {leading}
            {fields}
            <W54FilterChips filters={filters} choices={state.choices} set={state.set} />
          </>
        }
        end={clear}
      />
    </section>
  );
}
