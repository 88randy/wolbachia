import { useTranslation } from "react-i18next";
import { Button } from "../../ui/Button";
import { W53ChoiceField } from "../W53ChoiceField";
import type { useW54Page } from "./use-w54-page";
import { useW54FilterFields } from "./use-w54-filter-fields";
import { W54FilterChips } from "./W54FilterChips";

export function W54FilterBar({
  filters,
  change,
}: Pick<ReturnType<typeof useW54Page>, "filters" | "change">) {
  const { t } = useTranslation();
  const state = useW54FilterFields(filters, change);
  return (
    <section
      aria-label={t("analytics.filters.label")}
      className="flex flex-col gap-3 rounded-2xl border border-line bg-surface p-4 shadow-card"
    >
      <div className="flex flex-wrap gap-4">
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
      </div>
      <W54FilterChips filters={filters} choices={state.choices} set={state.set} />
      <Button variant="tertiary" size="sm" onClick={state.clear}>
        {t("analytics.filters.clear")}
      </Button>
    </section>
  );
}
