import { NumberCell } from "@/components/kit/NumberCell";
import { StatusBadge } from "@/components/kit/StatusBadge";
import { INCLUDE_VOIDED_PARAM } from "../data-table/table-state";
import styles from "./lab.module.css";
import { useFormatDateTime } from "../format/use-format-date-time";
import { useLanguage } from "../i18n/use-language";
import type { DataTableColumn } from "../data-table/table-types";
import type { Count, LabScope } from "./lab-query";
import { nameOrDash } from "../lookups/use-reference-names";
import { EmptyValue } from "../ui/EmptyValue";
import { BagCodeLink } from "./trace/BagCodeLink";
import { CountHistoryActions } from "./CountHistoryActions";
function observationColumns(language: string): DataTableColumn<Count>[] {
  return [
    {
      id: "bag_id",
      headerKey: "lab.history.bag",
      cell: (count) => (count.bag_code ? <BagCodeLink code={count.bag_code} /> : <EmptyValue />),
    },
    {
      id: "value",
      headerKey: "lab.count.value",
      align: "end",
      cell: (count) => (
        <span className={count.voided ? styles.voided : undefined}>
          {new Intl.NumberFormat(language).format(count.value)}
        </span>
      ),
    },
  ];
}
function whoWhenColumns(format: ReturnType<typeof useFormatDateTime>): DataTableColumn<Count>[] {
  return [
    {
      id: "created_by",
      headerKey: "lab.history.author",
      cell: (count) => nameOrDash(count.created_by_name),
    },
    {
      id: "created_at",
      headerKey: "lab.history.time",
      cell: (count) => <time dateTime={count.created_at}>{format(count.created_at)}</time>,
    },
    ORDINAL_COLUMN,
  ];
}
/** The attempt number opens every attempt of the same bag, voided ones included. */
const ORDINAL_COLUMN: DataTableColumn<Count> = {
  id: "ordinal",
  headerKey: "lab.history.attempt",
  align: "end",
  cell: (count) =>
    count.bag_code ? (
      <NumberCell
        value={count.ordinal}
        link={{
          to: "/lab/count-history",
          search: { code: count.bag_code, [INCLUDE_VOIDED_PARAM]: "true" },
        }}
        filter={count.bag_code}
      />
    ) : (
      count.ordinal
    ),
};
export function useHistoryColumns(scope: LabScope, draftKey: string): DataTableColumn<Count>[] {
  const format = useFormatDateTime();
  const { language } = useLanguage();
  return [
    ...observationColumns(language),
    ...whoWhenColumns(format),
    {
      id: "status",
      headerKey: "lab.queue.status",
      cell: (count) => (
        <StatusBadge domain="eggCount" state={count.voided ? "voided" : "recorded"} />
      ),
    },
    {
      id: "actions",
      headerKey: "lab.history.actions",
      cell: (count) => <CountHistoryActions count={count} scope={scope} draftKey={draftKey} />,
    },
  ];
}
