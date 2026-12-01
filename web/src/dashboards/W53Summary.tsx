import type { MessageKey } from "@wolbachia/i18n";
import { useTranslation } from "react-i18next";
import { useLanguage } from "../i18n/use-language";
import { W53FigureLink } from "./W53FigureLink";
import { W53MetricValue } from "./W53MetricValue";
import type { W53Dashboard } from "./w53-query";

const FIELDS = ["counted", "positive", "eggs", "excluded", "missing_count"] as const;
const LABELS: Record<(typeof FIELDS)[number], MessageKey> = {
  counted: "analytics.w53.counted",
  positive: "analytics.w53.positive",
  eggs: "analytics.w53.eggs",
  excluded: "analytics.w53.excluded",
  missing_count: "analytics.w53.missingCount",
};
const CELL =
  "flex h-full flex-col gap-2 rounded-2xl border border-line bg-surface p-4 text-ink no-underline shadow-card hover:border-action";

/** Counts and the backend's lab average, with the exact cohort behind each figure. */
export function W53Summary({ totals }: { totals: W53Dashboard["totals"] }) {
  const { t } = useTranslation();
  const format = new Intl.NumberFormat(useLanguage().language);
  return (
    <ul
      aria-label={t("analytics.w53.summary")}
      className="m-0 grid list-none grid-cols-[repeat(auto-fit,minmax(min(100%,11.5rem),1fr))] gap-4 p-0"
    >
      {FIELDS.map((field) => (
        <li key={field}>
          <W53FigureLink totals={totals} className={CELL}>
            <span className="text-sm text-ink-2">{t(LABELS[field])}</span>
            <span className="text-3xl font-bold tabular-nums">{format.format(totals[field])}</span>
          </W53FigureLink>
        </li>
      ))}
      <li>
        <W53FigureLink totals={totals} className={CELL}>
          <span className="text-sm text-ink-2">{t("analytics.w53.average")}</span>
          <span className="text-3xl font-bold tabular-nums">
            <W53MetricValue metric={totals.eggs_per_counted} />
          </span>
        </W53FigureLink>
      </li>
    </ul>
  );
}
