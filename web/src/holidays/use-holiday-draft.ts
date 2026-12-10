import { useState } from "react";
import { draftOf, MAX_HOLIDAYS } from "./holiday-draft";
import type { HolidayDraft, HolidayDraftRow } from "./holiday-draft";
import type { HolidayEntry } from "./holiday-queries";

const nextKey = (rows: readonly HolidayDraftRow[]) =>
  Math.max(-1, ...rows.map((row) => row.key)) + 1;

/** The editable copy of one year: rows are added, changed or left out of the next revision. */
export function useHolidayDraft(year: number | null, dates: readonly HolidayEntry[]) {
  const initial = draftOf(year, dates);
  const [draft, setDraft] = useState<HolidayDraft>(initial);
  const setRows = (rows: (current: HolidayDraftRow[]) => HolidayDraftRow[]) => {
    setDraft((current) => ({ ...current, rows: rows(current.rows) }));
  };
  return {
    draft,
    isFull: draft.rows.length >= MAX_HOLIDAYS,
    setYear: (value: string) => {
      setDraft((current) => ({ ...current, year: value.replace(/\D/g, "") }));
    },
    patchRow: (key: number, next: Partial<HolidayDraftRow>) => {
      setRows((rows) => rows.map((row) => (row.key === key ? { ...row, ...next } : row)));
    },
    removeRow: (key: number) => {
      setRows((rows) => rows.filter((row) => row.key !== key));
    },
    addRow: () => {
      setRows((rows) =>
        rows.length >= MAX_HOLIDAYS
          ? rows
          : [...rows, { key: nextKey(rows), date: "", name_key: "", name: "" }],
      );
    },
    reset: () => {
      setDraft(initial);
    },
  };
}

export type HolidayDraftState = ReturnType<typeof useHolidayDraft>;
