import type { ChangeEvent } from "react";
import { useId } from "react";
import { useTranslation } from "react-i18next";
import { Select } from "../../forms/Select";
import { FilterChip } from "../../data-table/FilterChip";
import { Button } from "../../ui/Button";
import { PieceSearch } from "./PieceSearch";
import type { PiecePickerState } from "./use-piece-picker";

function usePieceOrdering(picker: PiecePickerState) {
  const { t } = useTranslation();
  const id = useId();
  return {
    id,
    label: t("allocation.piece.order"),
    value: picker.ordering,
    options: [
      { value: "piece__code", label: t("allocation.piece.ascending") },
      { value: "-piece__code", label: t("allocation.piece.descending") },
    ],
    onChange: (event: ChangeEvent<HTMLSelectElement>) => {
      picker.sort(event.target.value);
    },
  };
}
export function PieceFilters({ picker }: { picker: PiecePickerState }) {
  const { t } = useTranslation();
  const ordering = usePieceOrdering(picker);
  return (
    <>
      <PieceSearch picker={picker} />
      <Select {...ordering} />
      <div className="flex min-w-0 flex-wrap gap-2 [&_span]:min-w-0 [&_span]:break-all [&>span]:h-auto [&>span]:flex-wrap [&>button]:h-auto [&>button]:flex-wrap">
        <FilterChip
          name={t("allocation.piece.stock")}
          value={t("table.filters.default", { value: t("allocation.piece.currentLocation") })}
        />
        {picker.pieceCode && (
          <FilterChip
            name={t("allocation.piece.label")}
            value={picker.pieceCode}
            onRemove={picker.clear}
          />
        )}
      </div>
      {picker.pieceCode && (
        <Button variant="ghost" onClick={picker.clear}>
          {t("table.filters.clear")}
        </Button>
      )}
    </>
  );
}
