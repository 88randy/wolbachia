import { useTranslation } from "react-i18next";
import { SNAPSHOT_METRIC_LABELS, isSnapshotMetric } from "./snapshot-query";

/** The figure's name; a code a newer API adds still shows as its code, never blank. */
export function SnapshotMetricName({ metric }: { metric: string }) {
  const { t } = useTranslation();
  return <span>{isSnapshotMetric(metric) ? t(SNAPSHOT_METRIC_LABELS[metric]) : metric}</span>;
}
