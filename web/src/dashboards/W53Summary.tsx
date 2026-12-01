import { useTranslation } from "react-i18next";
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
    <ul
      aria-label={t("analytics.w53.summary")}
      className="m-0 grid list-none grid-cols-1 gap-3 p-0 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-6"
    >
      {FIELDS.map((field) => (
        <li key={field} className="min-w-0">
          <W53Kpi field={field} totals={totals} previous={previous} />
        </li>
      ))}
    </ul>
  );
}
