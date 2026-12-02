import type { MessageKey } from "@wolbachia/i18n";
import { useTranslation } from "react-i18next";
import { figureTarget } from "./figure-link";
import type { Figure } from "./figure-query";
import { FigureLink } from "./FigureLink";
import { useFigureFormat } from "./use-figure-format";

const LABELS: Readonly<Record<string, MessageKey>> = {
  voided: "figures.exclusions.voided",
  unapplied: "figures.exclusions.unapplied",
  provisional: "figures.exclusions.provisional",
};

/** Fuel records left out of the ratio, each with the list behind its count. */
export function W55Exclusions({ figure }: { figure: Figure }) {
  const { t } = useTranslation();
  const format = useFigureFormat();
  const entries = Object.entries(figure.exclusions).flatMap(([cohort, count]) => {
    const label = LABELS[cohort];
    return label === undefined ? [] : [{ cohort, count, label }];
  });
  if (entries.length === 0) return null;
  return (
    <p className="m-0 flex flex-wrap gap-x-2">
      <span>{t("figures.exclusions.title")}</span>
      {entries.map(({ cohort, count, label }) => (
        <FigureLink
          key={cohort}
          target={figureTarget(figure.source_endpoint, { ...figure.link_filters, cohort })}
        >
          {t(label)}
          {" · "}
          <span className="font-mono tabular-nums">{format.number(count)}</span>
        </FigureLink>
      ))}
    </p>
  );
}
