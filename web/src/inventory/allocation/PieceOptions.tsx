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
/** Code, lot and unit; the piece UUID is only the option value, never shown. */
function pieceOptions(rows: readonly Schemas["Stock"][], value: string, selectedLabel: string) {
  const pieces = rows.flatMap((row) =>
    row.piece_id
      ? [
          {
            value: row.piece_id,
            label: [row.piece_code, row.lot_code, row.unit].filter(Boolean).join(" · "),
          },
        ]
      : [],
  );
  return value && !pieces.some((piece) => piece.value === value)
    ? [{ value: value, label: selectedLabel }, ...pieces]
    : pieces;
}
function usePieceField({ picker, selection }: Props) {
  const { t } = useTranslation();
  const id = useId();
  const rows = picker.stock.data?.results ?? [];
  const selectedCode = picker.chosenCode || selection.valueLabel || "";
  const options = pieceOptions(rows, selection.value, selectedCode || t("allocation.piece.label"));
  const field = {
    id,
    label: t("allocation.piece.label"),
    value: selection.value,
    options: [{ value: "", label: t("allocation.piece.choose") }, ...options],
    onChange: (event: ChangeEvent<HTMLSelectElement>) => {
      const row = rows.find((piece) => piece.piece_id === event.target.value);
      if (!row?.piece_id) return;
      picker.setChosenCode(row.piece_code ?? "");
      selection.onChange(row.piece_id, row.unit_version_id, row.piece_code ?? "");
    },
  };
  return { field, rows, selectedCode };
}
export function PieceOptions(props: Props) {
  const { t } = useTranslation();
  const { picker, selection } = props;
  const { field, rows, selectedCode } = usePieceField(props);
  return (
    <>
      <Select {...field} />
      {rows.length === 0 && <p className="m-0 text-xs text-ink-2">{t("allocation.piece.empty")}</p>}
      {selection.value && selectedCode && (
        <p className="m-0 break-all font-mono text-xs text-ink">
          {t("allocation.piece.selected", { code: selectedCode })}
        </p>
      )}
      <PiecePager picker={picker} />
    </>
  );
}
