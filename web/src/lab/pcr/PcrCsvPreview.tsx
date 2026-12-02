import type { MessageKey } from "@wolbachia/i18n";
import { AlertTriangle, CheckCircle2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { CardTable } from "../../components/kit/CardTable";
import type { CardTableColumn } from "../../components/kit/CardTable";
import { EmptyValue } from "../../ui/EmptyValue";
import type { PcrPreview } from "./pcr-api";
import { outcomeKey, targetKey } from "./pcr-status";

type PreviewRow = PcrPreview["rows"][number];

function RowProblems({ row }: { row: PreviewRow }) {
  const { t } = useTranslation();
  if (row.problems.length === 0)
    return (
      <span className="inline-flex items-center gap-1 text-success-fg">
        <CheckCircle2 aria-hidden="true" className="size-4" />
        {t("pcr.action.done")}
      </span>
    );
  return (
    <ul className="m-0 flex list-none flex-col gap-0.5 p-0 text-critical-fg">
      {row.problems.map((error) => (
        <li key={`${error.field}-${error.code}`} className="inline-flex items-center gap-1">
          <AlertTriangle aria-hidden="true" className="size-4 flex-none" />
          {t(`pcr.row.${error.code}` as MessageKey, error.params as Record<string, unknown>)}
        </li>
      ))}
    </ul>
  );
}

type Translate = (key: MessageKey) => string;

function lineColumns(t: Translate): CardTableColumn<PreviewRow>[] {
  return [
    {
      id: "line",
      header: t("pcr.col.line"),
      align: "end",
      priority: "low",
      cell: (row) => row.line,
    },
    { id: "code", header: t("pcr.col.code"), fit: "nowrap", cell: (row) => row.sample_code },
  ];
}

function usePreviewColumns(): CardTableColumn<PreviewRow>[] {
  const { t } = useTranslation();
  return [
    ...lineColumns(t),
    {
      id: "target",
      header: t("pcr.col.targets"),
      cell: (row) => (row.target ? t(targetKey(row.target)) : <EmptyValue />),
    },
    {
      id: "outcome",
      header: t("pcr.col.status"),
      cell: (row) => (row.outcome ? t(outcomeKey(row.outcome)) : <EmptyValue />),
    },
    {
      id: "serotype",
      header: t("pcr.col.serotype"),
      cell: (row) => row.serotype || <EmptyValue />,
    },
    {
      id: "ct",
      header: t("pcr.col.ct"),
      align: "end",
      cell: (row) => row.ct_value ?? <EmptyValue />,
    },
    { id: "problems", header: t("pcr.col.problems"), cell: (row) => <RowProblems row={row} /> },
  ];
}

/** The checked file, line by line: what will be saved, and each problem to fix in the file. */
export function PcrCsvPreview({ preview }: { preview: PcrPreview }) {
  const { t } = useTranslation();
  return (
    <div className="max-h-[28rem] overflow-auto rounded-xl border border-line">
      <CardTable
        label={t("pcr.results.previewTitle")}
        columns={usePreviewColumns()}
        rows={preview.rows}
        rowKey={(row) => String(row.line)}
      />
    </div>
  );
}
