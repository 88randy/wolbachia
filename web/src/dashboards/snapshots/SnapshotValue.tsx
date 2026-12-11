import { useTranslation } from "react-i18next";
import { useFormatNumber } from "../../format/use-formatters";
import { StatusPill } from "../../ui/StatusPill";
import { isPercent, snapshotReasonKey } from "./snapshot-display";
import type { MetricSnapshot } from "./snapshot-query";

/**
 * The frozen value: the number the API stored, or "Pendiente" with the reason it has none.
 * A missing value is never shown as zero and never recalculated here.
 */
export function SnapshotValue({
  snapshot,
}: {
  snapshot: Pick<MetricSnapshot, "value" | "reason" | "metric">;
}) {
  const { t } = useTranslation();
  const format = useFormatNumber();
  if (snapshot.value === null)
    return (
      <StatusPill tone="warning">
        {t("snapshots.value.pending")}
        <span className="sr-only">{t(snapshotReasonKey(snapshot.reason))}</span>
      </StatusPill>
    );
  return (
    <span className="font-mono tabular-nums">
      {format(snapshot.value)}
      {isPercent(snapshot.metric) ? " %" : ""}
    </span>
  );
}
