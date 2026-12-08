import { useTranslation } from "react-i18next";
import { useFormatNumber } from "../../format/use-formatters";
import { EmptyValue } from "../../ui/EmptyValue";
import { StatusPill } from "../../ui/StatusPill";
import { isPercent, metricKind } from "./larval-metric";

interface Props {
  value: number | null;
  unit: string;
  reason: string | null;
}

/** One index of a survey: the number, or its pending / no-base state as text and icon. */
export function LarvalMetricValue({ value, unit, reason }: Props) {
  const { t } = useTranslation();
  const format = useFormatNumber();
  const kind = metricKind(value, reason);
  if (kind === "pending")
    return (
      <StatusPill tone="warning">
        {t("larval.metric.pending")}
        <span className="sr-only">{t("larval.metric.pendingHint")}</span>
      </StatusPill>
    );
  if (kind === "zero")
    return (
      <StatusPill tone="neutral">
        {t("larval.metric.zero")}
        <span className="sr-only">{t("larval.metric.zeroHint")}</span>
      </StatusPill>
    );
  if (value === null) return <EmptyValue />;
  return (
    <span className="font-mono tabular-nums">
      {format(value)}
      {isPercent(unit) ? " %" : ""}
    </span>
  );
}
