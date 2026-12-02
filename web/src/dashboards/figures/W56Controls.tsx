/* eslint-disable max-lines-per-function -- presentational JSX of a dashboard; splitting it into one-use fragments would hurt readability. */
import { useTranslation } from "react-i18next";
import { W53ChoiceField } from "../W53ChoiceField";
import { METRIC_LABELS } from "./figure-metrics";
import type { CompareGroup, CompareMetric } from "./figure-query";

interface W56ControlsProps {
  metrics: readonly CompareMetric[];
  metric: CompareMetric | undefined;
  group: CompareGroup;
  go: (patch: Record<string, string | undefined>) => void;
}

/** What is compared (one metric) and across what (centers or quadrants). */
export function W56Controls({ metrics, metric, group, go }: W56ControlsProps) {
  const { t } = useTranslation();
  return (
    <div
      role="group"
      aria-label={t("figures.w56.controls")}
      className="flex flex-wrap items-end gap-2"
    >
      <W53ChoiceField
        id="w56-metric"
        label={t("figures.w56.metric")}
        value={metric ?? ""}
        options={metrics.map((value) => ({ value, label: t(METRIC_LABELS[value]) }))}
        onChange={(value) => {
          go({ metric: value, page: undefined });
        }}
      />
      <W53ChoiceField
        id="w56-group"
        label={t("comparison.filter.groupBy")}
        value={group}
        options={(["quadrant", "center"] as const).map((value) => ({
          value,
          label: t(`comparison.group.${value}`),
        }))}
        onChange={(value) => {
          go({ group_by: value, page: undefined });
        }}
      />
    </div>
  );
}
