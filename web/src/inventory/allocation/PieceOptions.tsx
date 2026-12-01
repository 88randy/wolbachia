import type { ChangeEvent } from "react";
import type { Schemas } from "@wolbachia/api-client";
import { useId } from "react";
import { useTranslation } from "react-i18next";
import { Select } from "../../forms/Select";
import { PiecePager } from "./PiecePager";
import type { PiecePickerProps } from "./PiecePicker";
import type { PiecePickerState } from "./use-piece-picker";

interface Props {
  picker: PiecePickerState;
  selection: PiecePickerProps;
}
function pieceOptions(rows: readonly Schemas["Stock"][], value: string) {
  const pieces = rows.flatMap((row) =>
    row.piece_id ? [{ value: row.piece_id, label: row.piece_id }] : [],
  );
  return value && !pieces.some((piece) => piece.value === value)
    ? [{ value: value, label: value }, ...pieces]
    : pieces;
}
export function PieceOptions({ picker, selection }: Props) {
  const { t } = useTranslation();
  const id = useId();
  const rows = picker.stock.data?.results ?? [];
  const options = pieceOptions(rows, selection.value);
  const field = {
    id,
    label: t("allocation.piece.label"),
    value: selection.value,
    options: [{ value: "", label: t("allocation.piece.choose") }, ...options],
    onChange: (event: ChangeEvent<HTMLSelectElement>) => {
      const row = rows.find((piece) => piece.piece_id === event.target.value);
      if (row?.piece_id) selection.onChange(row.piece_id, row.unit_version_id);
    },
  };
  return (
    <>
      <Select {...field} />
      {rows.length === 0 && <p className="m-0 text-xs text-ink-2">{t("allocation.piece.empty")}</p>}
      {selection.value && (
        <p className="m-0 break-all font-mono text-xs text-ink">
          {t("allocation.piece.selected", { id: selection.value })}
        </p>
      )}
      <PiecePager picker={picker} />
    </>
  );
}
