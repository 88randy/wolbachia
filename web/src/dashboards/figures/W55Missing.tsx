import { useTranslation } from "react-i18next";
import { FigureUnavailableRow } from "@/components/kit/FigureUnavailableRow";
import { OPERATIONS_METRICS } from "./figure-query";
import type { OperationsDashboard } from "./figure-query";
import { W55Kpi } from "./W55Kpi";

/** Figures without a value: compact chips at the end of the title-row meta, never a row alone. */
export function W55Missing({ figures }: { figures: OperationsDashboard["figures"] | undefined }) {
  const { t } = useTranslation();
  const missing = OPERATIONS_METRICS.flatMap((metric) => {
    const figure = figures?.[metric];
    return figure?.value === null ? [<W55Kpi key={metric} metric={metric} figure={figure} />] : [];
  });
  return (
    <FigureUnavailableRow label={t("figures.w55.unavailable")}>{missing}</FigureUnavailableRow>
  );
}
