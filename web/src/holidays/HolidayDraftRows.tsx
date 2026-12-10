import { Plus, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { TextField } from "../forms/TextField";
import { Button } from "../ui/Button";
import type { HolidayDraftRow } from "./holiday-draft";
import { holidayName } from "./holiday-labels";
import type { HolidayDraftState } from "./use-holiday-draft";

interface RowProps {
  row: HolidayDraftRow;
  state: HolidayDraftState;
}

/** A seeded day keeps its translated name; a day an admin adds takes free text. */
function NameCell({ row, state }: RowProps) {
  const { t } = useTranslation();
  if (row.name_key !== "")
    return <p className="m-0 pb-2 text-label text-ink">{holidayName(row, t)}</p>;
  return (
    <TextField
      id={`holiday-${String(row.key)}-name`}
      label={t("holidays.form.name")}
      value={row.name}
      maxLength={80}
      required
      onChange={(event) => {
        state.patchRow(row.key, { name: event.target.value });
      }}
    />
  );
}

function DraftRow({ row, state }: RowProps) {
  const { t } = useTranslation();
  return (
    <li className="grid grid-cols-[minmax(0,10rem)_minmax(0,1fr)_auto] items-end gap-3">
      <TextField
        id={`holiday-${String(row.key)}-date`}
        type="date"
        label={t("holidays.form.date")}
        value={row.date}
        required
        onChange={(event) => {
          state.patchRow(row.key, { date: event.target.value });
        }}
      />
      <NameCell row={row} state={state} />
      <Button
        variant="secondary"
        aria-label={t("holidays.form.removeRow", { date: row.date })}
        leadingIcon={<X aria-hidden="true" />}
        onClick={() => {
          state.removeRow(row.key);
        }}
      />
    </li>
  );
}

/** The days of the draft revision, with "Agregar día" (capped like the server). */
export function HolidayDraftRows({ state }: { state: HolidayDraftState }) {
  const { t } = useTranslation();
  return (
    <>
      <ul className="m-0 flex list-none flex-col gap-3 p-0">
        {state.draft.rows.map((row) => (
          <DraftRow key={row.key} row={row} state={state} />
        ))}
      </ul>
      <Button
        variant="secondary"
        leadingIcon={<Plus aria-hidden="true" />}
        aria-disabled={state.isFull || undefined}
        onClick={state.addRow}
      >
        {t("holidays.form.addRow")}
      </Button>
    </>
  );
}
