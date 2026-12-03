import { useTranslation } from "react-i18next";
import { HEAT_LABELS } from "./w53-labels";
import { HEAT_BACKGROUND, HEAT_LEVELS } from "./heat-levels";

export function W53HeatLegend() {
  const { t } = useTranslation();
  return (
    <ul
      aria-label={t("analytics.w53.heatLegend")}
      className="m-0 flex list-none flex-wrap gap-x-5 gap-y-2 p-0 text-label text-ink"
    >
      {HEAT_LEVELS.map((level) => (
        <li key={level} className="flex items-center gap-2">
          <span
            aria-hidden="true"
            className="inline-block size-5 flex-none rounded-md border border-line-strong"
            style={{ background: HEAT_BACKGROUND[level] }}
          />
          {t(HEAT_LABELS[level])}
        </li>
      ))}
    </ul>
  );
}
