import { statusLabelKey } from "@wolbachia/i18n";
import { useTranslation } from "react-i18next";
import { CardTable } from "../../components/kit/CardTable";
import type { CardTableColumn } from "../../components/kit/CardTable";
import { Section } from "../../components/kit/Section";
import { StatusBadge } from "../../components/kit/StatusBadge";
import { useRetryWindow } from "../../quadrants/geography/use-retry-window";
import { Button } from "../../ui/Button";
import { blockerKeys } from "../inventory-fields";
import type { Putaway, PutawayRow } from "./use-putaway";

const REASON_KEYS = {
  putaway_unknown_code: "stockScan.reason.unknownCode",
  putaway_no_stock: "stockScan.reason.noStock",
  putaway_ambiguous_origin: "stockScan.reason.ambiguousOrigin",
  putaway_stock_reserved: "stockScan.reason.reserved",
  putaway_action_not_granted: "stockScan.reason.actionNotGranted",
} as const;

/** Why a unit was rejected: the put-away reasons, then the lot blockers, else a generic line. */
function reasonKey(reason: string | null) {
  if (reason === null) return "stockScan.reason.other";
  if (reason in REASON_KEYS) return REASON_KEYS[reason as keyof typeof REASON_KEYS];
  return blockerKeys[reason] ?? "stockScan.reason.other";
}

function RetryAction({ row, onRetry }: { row: PutawayRow; onRetry: (id: string) => void }) {
  const { t } = useTranslation();
  const isWaiting = useRetryWindow(row.failure?.retryAt ?? 0);
  if (!row.failure) return null;
  return (
    <span className="flex flex-wrap items-center gap-2">
      <span role="alert">{t(row.failure.key, { seconds: row.failure.seconds })}</span>
      {row.failure.isRetryable && (
        <Button
          variant="secondary"
          size="sm"
          disabled={isWaiting}
          onClick={() => {
            onRetry(row.id);
          }}
        >
          {t("stockScan.error.retry")}
        </Button>
      )}
    </span>
  );
}

function StateCell({ row }: { row: PutawayRow }) {
  const { t } = useTranslation();
  if (row.state === "sending") return <span>{t("stockScan.result.sending")}</span>;
  return row.result ? <StatusBadge domain="putawayResult" state={row.result.status} /> : null;
}

function useColumns(onRetry: (id: string) => void): CardTableColumn<PutawayRow>[] {
  const { t } = useTranslation();
  return [
    {
      id: "code",
      header: t("stockScan.result.code"),
      fit: "nowrap",
      cell: (row) => <span className="font-mono">{row.code}</span>,
    },
    { id: "status", header: t("stockScan.result.status"), cell: (row) => <StateCell row={row} /> },
    {
      id: "detail",
      header: t("stockScan.result.detail"),
      cell: (row) =>
        row.state === "failed" ? (
          <RetryAction row={row} onRetry={onRetry} />
        ) : row.result?.status === "rejected" ? (
          t(reasonKey(row.result.reason))
        ) : null,
    },
  ];
}

/** One line per scanned unit, newest first; a screen reader hears each result as it arrives. */
export function PutawayResults({ model }: { model: Putaway }) {
  const { t } = useTranslation();
  const columns = useColumns(model.retry);
  const last = model.rows.find((row) => row.result !== undefined);
  return (
    <Section title={t("stockScan.result.table")} inset="flush">
      <p role="status" className="sr-only">
        {last?.result &&
          t("stockScan.result.announce", {
            code: last.code,
            status: t(statusLabelKey("putawayResult", last.result.status)),
          })}
      </p>
      {model.rows.length === 0 ? (
        <p className="m-0 p-5 text-label text-ink-2">{t("stockScan.result.empty")}</p>
      ) : (
        <CardTable
          label={t("stockScan.result.table")}
          columns={columns}
          rows={model.rows}
          rowKey={(row) => row.id}
        />
      )}
    </Section>
  );
}
