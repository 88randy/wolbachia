import { useTranslation } from "react-i18next";
import { Button } from "../../ui/Button";
import type { useW54Page } from "./use-w54-page";
import { useW54FilterFields } from "./use-w54-filter-fields";
import type { FilterFieldsOptions } from "./use-w54-filter-fields";
import { W54FilterChips } from "./W54FilterChips";
import { W54FilterFields } from "./W54FilterFields";

export function W54FilterBar({
  filters,
  change,
  options,
}: Pick<ReturnType<typeof useW54Page>, "filters" | "change"> & {
  options?: FilterFieldsOptions;
}) {
  const { t } = useTranslation();
  const state = useW54FilterFields(filters, change, options);
  return (
    <section
      aria-label={t("analytics.filters.label")}
      className="flex flex-col gap-3 rounded-2xl border border-line bg-surface p-4 shadow-card"
    >
      <W54FilterFields fields={state.fields} />
      <W54FilterChips filters={filters} choices={state.choices} set={state.set} />
      {state.hasActiveFilters && (
        <Button variant="tertiary" size="sm" onClick={state.clear}>
          {t("analytics.filters.clear")}
        </Button>
      )}
    </section>
  );
}
