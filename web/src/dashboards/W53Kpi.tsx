import { useMemo } from "react";
import type { ReactNode } from "react";
import type { MessageKey } from "@wolbachia/i18n";
import { useTranslation } from "react-i18next";
import { FigureTile } from "@/components/kit/FigureTile";
import { useLanguage } from "../i18n/use-language";
import { W53FigureLink } from "./W53FigureLink";
import { W53KpiDelta } from "./W53KpiDelta";
import type { W53Dashboard } from "./w53-query";

const LABELS = {
  counted: "analytics.w53.counted",
  positive: "analytics.w53.positive",
  eggs: "analytics.w53.eggs",
  excluded: "analytics.w53.excluded",
  missing_count: "analytics.w53.missingCount",
  eggs_per_counted: "analytics.w53.average",
} as const satisfies Record<string, MessageKey>;
type Field = keyof typeof LABELS;
type Totals = W53Dashboard["totals"];

function valueOf(totals: Totals | null, field: Field) {
  return field === "eggs_per_counted"
    ? (totals?.eggs_per_counted.value ?? null)
    : (totals?.[field] ?? null);
}

interface W53KpiProps {
  field: Field;
  totals: Totals;
  previous: Totals | null;
  previousWeek: string | undefined;
}

/** One weekly total: linked to its block breakdown unless no list matches its cohort. */
export function W53Kpi({ field, totals, previous, previousWeek }: W53KpiProps) {
  const { t } = useTranslation();
  const { language } = useLanguage();
  const format = useMemo(
    () => new Intl.NumberFormat(language, { maximumFractionDigits: 1 }),
    [language],
  );
  const value = valueOf(totals, field);
  const linked = field !== "excluded" && field !== "missing_count";
  const comparison = { current: value, previous: valueOf(previous, field), previousWeek };
  const link = (body: ReactNode, className: string) => (
    <W53FigureLink totals={totals} className={className}>
      {body}
    </W53FigureLink>
  );
  return (
    <FigureTile
      label={t(LABELS[field])}
      value={value === null ? "—" : format.format(value)}
      delta={<W53KpiDelta {...comparison} />}
      link={linked ? link : undefined}
    />
  );
}
