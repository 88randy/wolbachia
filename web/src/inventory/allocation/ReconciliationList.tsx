import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ListPage } from "../../components/kit/ListPage";
import { DateField } from "../../ui/DateField";
import { FilterBar } from "../../data-table/FilterBar";
import { JustifyPanel } from "./JustifyPanel";
import { ReconciliationQuickView } from "./ReconciliationQuickView";
import { ReconciliationTable } from "./ReconciliationTable";
import { useReconciliationView } from "./use-reconciliation-view";
import type { AllocationScope } from "./allocation-query";
import type { ReconciliationRow } from "./reconciliation-equation";

/** W16 on the list template: one row per delivered line, the courier's day in the quick view. */
export function ReconciliationList({ scope }: { scope: AllocationScope }) {
  const { t } = useTranslation();
  const view = useReconciliationView(scope);
  const [selected, setSelected] = useState<ReconciliationRow | null>(null);
  return (
    <ListPage
      title={t("allocation.reconciliation.title")}
      description={t("allocation.reconciliation.equation")}
      actions={
        <DateField
          id="reconciliation-day"
          label={t("allocation.reconciliation.day")}
          value={view.controller.state.filters["date"] ?? ""}
          onChange={(day) => {
            view.controller.setFilter("date", day);
          }}
        />
      }
      quickView={<ReconciliationQuickView scope={scope} {...view} />}
    >
      <FilterBar controller={view.controller} />
      <ReconciliationTable view={view} onJustify={setSelected} />
      {selected && (
        <JustifyPanel
          key={selected.key}
          scope={scope}
          row={selected}
          onClose={() => {
            setSelected(null);
          }}
        />
      )}
    </ListPage>
  );
}
