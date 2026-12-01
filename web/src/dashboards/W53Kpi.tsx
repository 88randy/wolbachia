import { useMemo } from "react";
import type { MessageKey } from "@wolbachia/i18n";
import { useTranslation } from "react-i18next";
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
const CELL =
  "flex h-full min-w-0 flex-col gap-2 rounded-2xl border border-line bg-surface p-4 text-ink no-underline shadow-card";

function valueOf(totals: Totals | null, field: Field) {
  return field === "eggs_per_counted"
    ? (totals?.eggs_per_counted.value ?? null)
    : (totals?.[field] ?? null);
}

interface W53KpiProps {
  field: Field;
  totals: Totals;
  previous: Totals | null;
}

export function W53Kpi({ field, totals, previous }: W53KpiProps) {
  const { t } = useTranslation();
  const { language } = useLanguage();
  const format = useMemo(
    () => new Intl.NumberFormat(language, { maximumFractionDigits: 1 }),
    [language],
  );
  const value = valueOf(totals, field);
  const contents = (
    <>
      <span className="text-sm text-ink-2">{t(LABELS[field])}</span>
      <span className="text-3xl font-bold tabular-nums">
        {value === null ? "—" : format.format(value)}
      </span>
      <W53KpiDelta current={value} previous={valueOf(previous, field)} />
    </>
  );
  if (field === "excluded" || field === "missing_count")
    return <div className={CELL}>{contents}</div>;
  return (
    <W53FigureLink totals={totals} className={`${CELL} hover:border-action`}>
      {contents}
    </W53FigureLink>
  );
}
