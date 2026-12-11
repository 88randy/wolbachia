import { useTranslation } from "react-i18next";
import { FactList } from "../../components/kit/FactList";
import type { Fact } from "../../components/kit/FactList";
import { StatusBadge } from "../../components/kit/StatusBadge";
import { useFormatCalendarDate, useFormatNumber } from "../../format/use-formatters";
import { EntityName } from "../../lookups/EntityName";
import type { LabDetailSource } from "../lab-detail";
import { LarvalMetricValue } from "./LarvalMetricValue";
import { METRIC_LABELS, speciesLabelKey } from "./larval-query";
import type { LarvalMetric, LarvalSurvey } from "./larval-query";

function isKnownMetric(code: string): code is LarvalMetric {
  return code in METRIC_LABELS;
}

function useCountFacts(row: LarvalSurvey): Fact[] {
  const { t } = useTranslation();
  const formatNumber = useFormatNumber();
  const counts = [
    ["housesInspected", row.houses_inspected],
    ["housesPositive", row.houses_positive],
    ["containersInspected", row.containers_inspected],
    ["containersPositive", row.containers_positive],
    ["pupae", row.total_pupae],
  ] as const;
  return counts.map(([id, value]) => ({
    id,
    label: t(`larval.column.${id}`),
    value: formatNumber(value),
  }));
}

function useIndexFacts(row: LarvalSurvey): Fact[] {
  const { t } = useTranslation();
  return row.calculations.flatMap((calculation) => {
    const { metric } = calculation;
    if (!isKnownMetric(metric)) return [];
    const value = (
      <LarvalMetricValue
        value={calculation.value}
        unit={calculation.unit}
        reason={calculation.reason ?? null}
      />
    );
    return [{ id: metric, label: t(METRIC_LABELS[metric]), value }];
  });
}

function useSurveyFacts(row: LarvalSurvey): Fact[] {
  const { t } = useTranslation();
  const formatDate = useFormatCalendarDate();
  const species = speciesLabelKey(row.species);
  return [
    { id: "date", label: t("larval.column.date"), value: formatDate(row.surveyed_on) },
    { id: "species", label: t("larval.column.species"), value: species ? t(species) : row.species },
    {
      id: "quadrant",
      label: t("larval.filter.quadrant"),
      value: <EntityName kind="quadrant" id={row.quadrant_id} />,
    },
    { id: "protocol", label: t("larval.quickView.protocol"), value: row.protocol },
    ...useCountFacts(row),
    ...useIndexFacts(row),
  ];
}

function SurveyFacts({ row }: { row: LarvalSurvey }) {
  return <FactList facts={useSurveyFacts(row)} />;
}

/** W42 quick view: the raw counts and every index of the survey beside the list. */
export function useLarvalDetail(): LabDetailSource<LarvalSurvey> {
  const { t } = useTranslation();
  return {
    kind: t("larval.quickView.kind"),
    codeOf: (row) => row.code,
    of: (row) => ({
      status: <StatusBadge domain="larvalSurvey" state={row.is_voided ? "voided" : "active"} />,
      content: <SurveyFacts row={row} />,
    }),
  };
}
