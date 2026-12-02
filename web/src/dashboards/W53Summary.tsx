import { useTranslation } from "react-i18next";
import { FigureRow } from "@/components/kit/FigureRow";
import { W53Kpi } from "./W53Kpi";
import type { W53Dashboard } from "./w53-query";

const FIELDS = [
  "counted",
  "positive",
  "eggs",
  "excluded",
  "missing_count",
  "eggs_per_counted",
] as const;

/** Compare the same scoped laboratory cohort with its preceding epi week. */
export function W53Summary({
  totals,
  previous,
}: {
  totals: W53Dashboard["totals"];
  previous: W53Dashboard["previous_totals"];
}) {
  const { t } = useTranslation();
  return (
    <FigureRow label={t("analytics.w53.summary")}>
      {FIELDS.map((field) => (
        <W53Kpi key={field} field={field} totals={totals} previous={previous} />
      ))}
    </FigureRow>
  );
}
