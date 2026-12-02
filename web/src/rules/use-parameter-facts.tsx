import { useTranslation } from "react-i18next";
import type { Fact } from "../components/kit/FactList";
import { useFormatDate } from "../format/use-formatters";
import { CurrentParameterValue } from "./CurrentParameterValue";
import type { RuleParameter } from "./rules-query";
import { useParameterRangeText } from "./use-parameter-range-text";

/** The value in force, since when, the next scheduled change and the allowed range. */
export function useParameterFacts(parameter: RuleParameter): Fact[] {
  const { t } = useTranslation();
  const formatDate = useFormatDate();
  const range = useParameterRangeText(parameter);
  const dateOrNone = (iso: string | null) =>
    iso === null ? t("rules.cell.none") : formatDate(iso);
  return [
    {
      id: "value",
      label: t("rules.summary.value"),
      value: <CurrentParameterValue parameter={parameter} />,
    },
    { id: "since", label: t("rules.summary.since"), value: dateOrNone(parameter.effective_from) },
    { id: "next", label: t("rules.summary.next"), value: dateOrNone(parameter.next_change_at) },
    { id: "range", label: t("rules.summary.range"), value: range },
  ];
}
