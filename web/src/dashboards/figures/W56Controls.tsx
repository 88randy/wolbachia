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

const GROUPS = ["quadrant", "center"] as const;

/** What is compared (one metric) and across what (centers or quadrants). */
export function W56Controls({ metrics, metric, group, go }: W56ControlsProps) {
  const { t } = useTranslation();
  const metricOptions = metrics.map((value) => ({ value, label: t(METRIC_LABELS[value]) }));
  const groupOptions = GROUPS.map((value) => ({ value, label: t(`comparison.group.${value}`) }));
  const pick = (key: "metric" | "group_by") => (value: string) => {
    go({ [key]: value, page: undefined });
  };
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
        options={metricOptions}
        onChange={pick("metric")}
      />
      <W53ChoiceField
        id="w56-group"
        label={t("comparison.filter.groupBy")}
        value={group}
        options={groupOptions}
        onChange={pick("group_by")}
      />
    </div>
  );
}
