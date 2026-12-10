import { CircleCheck, CircleOff } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { DataTableColumn } from "../../data-table/table-types";
import { useFormatDateTime } from "../../format/use-format-date-time";
import type { PortalConfiguration } from "../reg-queries";

type Column = DataTableColumn<PortalConfiguration>;
type Row = PortalConfiguration;

const HISTORY_COLUMN_LABEL = {
  revision: "regulatory.portal.historyColRevision",
  date: "regulatory.portal.historyColDate",
  author: "regulatory.portal.historyColAuthor",
  mode: "regulatory.portal.historyColMode",
  enabled: "regulatory.portal.historyColEnabled",
} as const;

/** On or off, said with an icon and a word (never color alone). */
function EnabledCell({ isOn }: { isOn: boolean }) {
  const { t } = useTranslation();
  const Icon = isOn ? CircleCheck : CircleOff;
  return (
    <span className="inline-flex items-center gap-1.5">
      <Icon aria-hidden="true" className="size-4" />
      {isOn ? t("regulatory.portal.historyOn") : t("regulatory.portal.historyOff")}
    </span>
  );
}

/** The protection mode in words, with k when cells are hidden. */
function ModeCell({ row }: { row: Row }) {
  const { t } = useTranslation();
  return row.suppression_mode === "none"
    ? t("regulatory.portal.historyModeNone")
    : t("regulatory.portal.historyModeThreshold", { k: row.min_cell ?? "" });
}

/** The author, or the initial migration when there is none. */
function AuthorCell({ row }: { row: Row }) {
  const { t } = useTranslation();
  return row.author_name ?? t("regulatory.portal.historyMigrated");
}

/** Version, date, author, protection mode (with k) and whether the portal was on. */
export function usePortalHistoryColumns(): Column[] {
  const formatDateTime = useFormatDateTime();
  const key = (name: "revision" | "date" | "author" | "mode" | "enabled") =>
    HISTORY_COLUMN_LABEL[name];
  return [
    { id: "revision", headerKey: key("revision"), align: "end", cell: (row) => row.revision },
    {
      id: "date",
      headerKey: key("date"),
      cell: (row) => (row.created_at === null ? "" : formatDateTime(row.created_at)),
    },
    { id: "author", headerKey: key("author"), cell: (row) => <AuthorCell row={row} /> },
    { id: "mode", headerKey: key("mode"), cell: (row) => <ModeCell row={row} /> },
    { id: "enabled", headerKey: key("enabled"), cell: (row) => <EnabledCell isOn={row.enabled} /> },
  ];
}
