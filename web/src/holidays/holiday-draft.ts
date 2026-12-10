import type { HolidayEntry } from "./holiday-queries";

export interface HolidayDraftRow {
  key: number;
  date: string;
  /** Seeded rows keep their i18n key; rows an admin adds carry free text. */
  name_key: string;
  name: string;
}

export interface HolidayDraft {
  year: string;
  rows: HolidayDraftRow[];
}

export const MAX_HOLIDAYS = 60;

export function draftOf(year: number | null, dates: readonly HolidayEntry[]): HolidayDraft {
  return {
    year: year === null ? "" : String(year),
    rows: dates.map((entry, index) => ({
      key: index,
      date: entry.date,
      name_key: entry.name_key,
      name: entry.name,
    })),
  };
}

/** Why the draft cannot be saved yet, or null: the server checks the same rules again. */
export function draftProblem(draft: HolidayDraft): "year" | "date" | "name" | "duplicate" | null {
  const year = Number(draft.year);
  if (!Number.isInteger(year) || year < 2000 || year > 2100) return "year";
  if (draft.rows.some((row) => !row.date.startsWith(`${draft.year}-`))) return "date";
  if (draft.rows.some((row) => row.name_key === "" && row.name.trim() === "")) return "name";
  const days = draft.rows.map((row) => row.date);
  return new Set(days).size === days.length ? null : "duplicate";
}

export function bodyOf(draft: HolidayDraft, expectedRevision: number) {
  return {
    year: Number(draft.year),
    expected_revision: expectedRevision,
    dates: draft.rows.map((row) => ({
      date: row.date,
      name_key: row.name_key,
      name: row.name_key === "" ? row.name.trim() : "",
    })),
  };
}
