import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { TableCell } from "@/components/ui/table";
import { useFormatDateTime } from "../../format/use-format-date-time";
import { useFormatCalendarDate } from "../../format/use-formatters";
import { STATE_LABELS } from "./source-columns";
import type { CellKind } from "./source-columns";
import { useFigureFormat } from "./use-figure-format";

interface SourceCellProps {
  kind: CellKind;
  value: string;
  /** Incidents only: the code opens the record. */
  incidentCode: string | null;
}

function useCellText(kind: CellKind, value: string) {
  const { t } = useTranslation();
  const formatDate = useFormatCalendarDate();
  const formatDateTime = useFormatDateTime();
  const format = useFigureFormat();
  if (kind === "date") return formatDate(value);
  if (kind === "datetime") return formatDateTime(value);
  if (kind === "number") return format.number(Number(value), 2);
  if (kind === "state") return t(STATE_LABELS[value] ?? "figures.reason.unknown");
  return value;
}

export function SourceCell({ kind, value, incidentCode }: SourceCellProps) {
  const text = useCellText(kind, value);
  return (
    <TableCell className={kind === "number" ? "text-right font-mono tabular-nums" : "font-mono"}>
      {incidentCode !== null && value === incidentCode ? (
        <Link
          to="/incidents/$code"
          params={{ code: incidentCode }}
          className="text-action underline underline-offset-2"
        >
          {text}
        </Link>
      ) : (
        text
      )}
    </TableCell>
  );
}
