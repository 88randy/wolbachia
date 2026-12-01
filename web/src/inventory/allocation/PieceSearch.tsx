import type { ChangeEvent } from "react";
import { useId } from "react";
import { useTranslation } from "react-i18next";
import { TextField } from "../../forms/TextField";
import { Button } from "../../ui/Button";
import type { PiecePickerState } from "./use-piece-picker";

export function PieceSearch({ picker }: { picker: PiecePickerState }) {
  const { t } = useTranslation();
  const id = useId();
  const field = {
    id,
    label: t("allocation.piece.search"),
    value: picker.search,
    onChange: (event: ChangeEvent<HTMLInputElement>) => {
      picker.setSearch(event.target.value.trim());
    },
  };
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <div className="flex min-w-0 flex-wrap items-end gap-2">
        <TextField {...field} />
        <Button variant="secondary" disabled={!picker.hasValidSearch} onClick={picker.filter}>
          {t("allocation.piece.find")}
        </Button>
      </div>
      {!picker.hasValidSearch && (
        <p className="m-0 text-xs text-ink-2">{t("allocation.piece.invalidId")}</p>
      )}
    </div>
  );
}
