import { useTranslation } from "react-i18next";
import { FilterBar } from "../../data-table/FilterBar";
import { FilterChip } from "../../data-table/FilterChip";
import type { TableController } from "../../data-table/table-types";

export function WriteOffFilters({ controller }: { controller: TableController }) {
  const { t } = useTranslation();
  const chip = {
    name: t("allocation.writeOff.visibility"),
    value: t("table.filters.default", { value: t("allocation.writeOff.active") }),
  };
  return (
    <>
      <FilterBar controller={controller} />
      {!controller.state.includeVoided && (
        <div className="flex min-w-0 flex-wrap [&>span]:h-auto [&>span]:flex-wrap">
          <FilterChip {...chip} />
        </div>
      )}
    </>
  );
}
