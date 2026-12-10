import { useTranslation } from "react-i18next";
import { CardTable } from "../components/kit/CardTable";
import type { CardTableColumn } from "../components/kit/CardTable";
import { useFormatCalendarDate } from "../format/use-formatters";
import { holidayName, SOURCE_KEYS } from "./holiday-labels";
import type { HolidayEntry } from "./holiday-queries";

export interface HolidayRow extends HolidayEntry {
  /** Shown only on the organization screen, where national and local dates mix. */
  source?: "national" | "local";
}

function useColumns(withSource: boolean): CardTableColumn<HolidayRow>[] {
  const { t } = useTranslation();
  const formatDate = useFormatCalendarDate();
  const columns: CardTableColumn<HolidayRow>[] = [
    {
      id: "date",
      header: t("holidays.col.date"),
      fit: "nowrap",
      cell: (row) => formatDate(row.date),
    },
    { id: "name", header: t("holidays.col.name"), cell: (row) => holidayName(row, t) },
  ];
  if (!withSource) return columns;
  const source: CardTableColumn<HolidayRow> = {
    id: "source",
    header: t("holidays.col.source"),
    cell: (row) => (row.source === undefined ? "" : t(SOURCE_KEYS[row.source])),
  };
  return [...columns, source];
}

/** The dates of one year, in date order: day, name and (organization screen) where it comes from. */
export function HolidayDatesTable({ label, rows }: { label: string; rows: readonly HolidayRow[] }) {
  const { t } = useTranslation();
  const columns = useColumns(rows.some((row) => row.source !== undefined));
  if (rows.length === 0) {
    return <p className="m-0 px-5 py-4 text-label text-ink-2">{t("holidays.list.empty")}</p>;
  }
  return (
    <CardTable
      label={label}
      columns={columns}
      rows={[...rows].sort((a, b) => a.date.localeCompare(b.date))}
      rowKey={(row) => `${row.source ?? ""}-${row.date}`}
    />
  );
}
