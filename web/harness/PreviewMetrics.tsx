import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { FigureRow } from "../src/components/kit/FigureRow";
import { FigureTile } from "../src/components/kit/FigureTile";
import { useLanguage } from "../src/i18n/use-language";

const FIGURES = [
  { key: "refresh.preview.readings", value: 1284, delta: "+6.2 %", to: "/operations" },
  { key: "refresh.preview.eggs", value: 38, delta: "-2.1 %", to: "/operations" },
  { key: "refresh.preview.bags", value: 46, delta: "+4", to: "/lab" },
  { key: "refresh.preview.incidents", value: 12, delta: "-3", to: "/incidents" },
  { key: "refresh.preview.releases", value: 18500, delta: "+9 %", to: "/releases" },
] as const;

/** The kit figure row with sample numbers (dashboard template, part 1). */
export function PreviewMetrics() {
  const { t } = useTranslation();
  const { language } = useLanguage();
  const number = new Intl.NumberFormat(language);
  return (
    <FigureRow label={t("analytics.dashboards.operations.title")}>
      {FIGURES.map((figure) => (
        <FigureTile
          key={figure.key}
          label={t(figure.key)}
          value={number.format(figure.value)}
          delta={<span className="font-mono text-caption text-ink-2">{figure.delta}</span>}
          link={(body, className) => (
            <Link to={figure.to} className={className}>
              {body}
            </Link>
          )}
        />
      ))}
    </FigureRow>
  );
}
