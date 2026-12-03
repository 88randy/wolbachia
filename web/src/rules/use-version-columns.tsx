import { useMemo } from "react";
import type { DataTableColumn } from "../data-table/table-types";
import { useFormatDateTime } from "../format/use-format-date-time";
import { useFormatCalendarDate, useFormatNumber } from "../format/use-formatters";
import { useParameterLabels } from "./parameter-labels";
import type { RuleParameter, RuleParameterVersion } from "./rules-query";
import styles from "./rules.module.css";
import { useAuthorName } from "./use-author-name";
import { StatusBadge } from "@/components/kit/StatusBadge";
import { VoidVersionButton } from "./VoidVersionButton";

type Column = DataTableColumn<RuleParameterVersion>;

/** What the cells write: the value with its unit, a calendar day, a moment and an author. */
interface Writers {
  value: (version: RuleParameterVersion) => string;
  day: (isoDate: string) => string;
  moment: (iso: string) => string;
  author: (username: string | null) => string;
}

/** When and who in one column (the author is a muted second line), so the table fits its card. */
function createdColumn(write: Writers): Column {
  return {
    id: "created_at",
    headerKey: "rules.history.created",
    cell: (version) => (
      <span className="flex flex-col">
        <span className="whitespace-nowrap">{write.moment(version.created_at)}</span>
        <span className="text-caption text-ink-2">{write.author(version.created_by_username)}</span>
      </span>
    ),
  };
}

function detailColumns(write: Writers): Column[] {
  return [
    { id: "value", headerKey: "rules.history.value", align: "end", cell: write.value },
    {
      id: "effective_from",
      headerKey: "rules.history.effective",
      cell: (version) => write.day(version.effective_date),
    },
    {
      id: "status",
      headerKey: "rules.history.status",
      cell: (version) => <StatusBadge domain="ruleVersion" state={version.status} />,
    },
    {
      id: "reason",
      headerKey: "rules.history.reason",
      cell: (version) => <span className={styles.reasonText}>{version.reason}</span>,
    },
    createdColumn(write),
  ];
}

interface VersionColumnsOptions {
  parameter: RuleParameter;
  /** Adds the "Actions" column (the user holds `rule_parameter_version.void`). */
  canVoid: boolean;
  onVoid: (version: RuleParameterVersion) => void;
  blockedNoteId: string;
}

function actionColumn({ onVoid, blockedNoteId }: VersionColumnsOptions): Column {
  return {
    id: "actions",
    headerKey: "rules.history.actions",
    cell: (version) => (
      <VoidVersionButton version={version} onVoid={onVoid} blockedNoteId={blockedNoteId} />
    ),
  };
}

/**
 * Columns of the history: value with its unit, the day it applies from, status, reason, author
 * and when it was recorded, plus "Void" for who may. Read only otherwise.
 */
export function useVersionColumns(options: VersionColumnsOptions): readonly Column[] {
  const labels = useParameterLabels();
  const formatNumber = useFormatNumber();
  const formatCalendarDate = useFormatCalendarDate();
  const formatDateTime = useFormatDateTime();
  const authorName = useAuthorName();
  const { parameter, canVoid, onVoid, blockedNoteId } = options;
  return useMemo(() => {
    const write: Writers = {
      value: (version) => labels.valueText(parameter, version.value, formatNumber),
      day: formatCalendarDate,
      moment: formatDateTime,
      author: authorName,
    };
    const columns = detailColumns(write);
    return canVoid
      ? [...columns, actionColumn({ parameter, canVoid, onVoid, blockedNoteId })]
      : columns;
  }, [
    parameter,
    canVoid,
    onVoid,
    blockedNoteId,
    labels,
    formatNumber,
    formatCalendarDate,
    formatDateTime,
    authorName,
  ]);
}
