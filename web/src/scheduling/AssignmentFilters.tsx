import { useTranslation } from "react-i18next";
import { FilterBar } from "../data-table/FilterBar";
import type { TableController } from "../data-table/table-types";
import { SelectMenu } from "../ui/SelectMenu";
import { ASSIGNMENT_ORDER } from "./assignment-table";

export function AssignmentFilters({ controller }: { controller: TableController }) {
  const { t } = useTranslation();
  const sort = controller.state.sort;
  const ordering = `${sort?.direction === "desc" ? "-" : ""}${sort?.id ?? "code"}`;
  return (
    <FilterBar
      controller={controller}
      actions={
        <div className="flex min-w-0 flex-col gap-1">
          <label htmlFor="assignment-order" className="text-xs font-semibold">
            {t("scheduling.assign.ordering")}
          </label>
          <SelectMenu
            id="assignment-order"
            value={ordering}
            options={ASSIGNMENT_ORDER.map((option) => ({
              value: option.value,
              label: t(option.label),
            }))}
            onValueChange={controller.setOrdering}
          />
        </div>
      }
    />
  );
}
