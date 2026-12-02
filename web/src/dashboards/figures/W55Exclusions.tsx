import type { MessageKey } from "@wolbachia/i18n";
import { useTranslation } from "react-i18next";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { figureTarget } from "./figure-link";
import type { Figure } from "./figure-query";
import { FigureLink } from "./FigureLink";
import { useFigureFormat } from "./use-figure-format";

const LABELS: Readonly<Record<string, MessageKey>> = {
  voided: "figures.exclusions.voided",
  unapplied: "figures.exclusions.unapplied",
  provisional: "figures.exclusions.provisional",
};

function exclusionEntries(figure: Figure) {
  return Object.entries(figure.exclusions).flatMap(([cohort, count]) => {
    const label = LABELS[cohort];
    return label === undefined ? [] : [{ cohort, count, label }];
  });
}

/** Fuel records left out of the ratio: one line with the total; the popover lists each cohort. */
export function W55Exclusions({ figure }: { figure: Figure }) {
  const { t } = useTranslation();
  const format = useFigureFormat();
  const entries = exclusionEntries(figure);
  if (entries.length === 0) return null;
  const total = entries.reduce((sum, entry) => sum + entry.count, 0);
  return (
    <Popover>
      <PopoverTrigger className="w-max rounded text-left text-action underline-offset-2 hover:underline">
        {t("figures.exclusions.short", { count: format.number(total) })}
      </PopoverTrigger>
      <PopoverContent className="w-auto text-label">
        <p className="m-0 mb-1 text-caption text-ink-2">{t("figures.exclusions.title")}</p>
        <ul className="m-0 flex list-none flex-col gap-1 p-0">
          {entries.map(({ cohort, count, label }) => (
            <li key={cohort}>
              <FigureLink
                target={figureTarget(figure.source_endpoint, { ...figure.link_filters, cohort })}
              >
                {t(label)} · <span className="font-mono tabular-nums">{format.number(count)}</span>
              </FigureLink>
            </li>
          ))}
        </ul>
      </PopoverContent>
    </Popover>
  );
}
