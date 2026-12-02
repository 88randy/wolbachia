/* eslint-disable max-lines-per-function -- presentational JSX of a dashboard; splitting it into one-use fragments would hurt readability. */
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Toolbar } from "@/components/kit/Toolbar";
import { Button } from "../../ui/Button";
import { W53ChoiceField } from "../W53ChoiceField";
import type { useW54Page } from "./use-w54-page";
import { useW54FilterFields } from "./use-w54-filter-fields";
import type { FilterFieldsOptions } from "./use-w54-filter-fields";
import { W54FilterChips } from "./W54FilterChips";

/** W54, W55 and W56 filters in one toolbar row: fields, active chips and "Limpiar". */
export function W54FilterBar({
  filters,
  change,
  options,
  leading,
}: Pick<ReturnType<typeof useW54Page>, "filters" | "change"> & {
  options?: FilterFieldsOptions;
  /** Screen controls that lead the same row (W56: metric and grouping). */
  leading?: ReactNode;
}) {
  const { t } = useTranslation();
  const state = useW54FilterFields(filters, change, options);
  return (
    <section aria-label={t("analytics.filters.label")} className="min-w-0">
      <Toolbar
        start={
          <>
            {leading}
            {state.fields.map((field) => (
              <W53ChoiceField
                key={field.key}
                id={`w54-${field.key}`}
                label={field.label}
                value={field.value}
                options={field.options}
                onChange={field.onChange}
              />
            ))}
            <W54FilterChips filters={filters} choices={state.choices} set={state.set} />
          </>
        }
        end={
          state.hasActiveFilters && (
            <Button variant="tertiary" size="sm" onClick={state.clear}>
              {t("analytics.filters.clear")}
            </Button>
          )
        }
      />
    </section>
  );
}
