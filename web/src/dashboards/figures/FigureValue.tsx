import { useTranslation } from "react-i18next";
import type { Figure } from "./figure-query";
import { partTarget } from "./figure-link";
import type { FigurePart } from "./figure-link";
import { figureReasonKey } from "./figure-reason";
import { FigureLink } from "./FigureLink";
import { useFigureFormat } from "./use-figure-format";

/** Why there is no value, the Wilson interval when the API sends one, and the open-period mark. */
function FigureNotes({ figure }: { figure: Figure }) {
  const { t } = useTranslation();
  const format = useFigureFormat();
  const bounds = figure.confidence_interval;
  const hasInterval = bounds?.lower != null && bounds.upper != null;
  return (
    <>
      {figure.reason && (
        <span className="max-w-56 text-xs whitespace-normal text-ink-2">
          {t(figureReasonKey(figure.reason))}
        </span>
      )}
      {hasInterval && (
        <span className="text-xs text-ink-2">
          {t("figures.value.interval")}: {format.number(bounds.lower, 1)}–
          {format.number(bounds.upper, 1)} %
        </span>
      )}
      {figure.partial && <span className="text-xs text-ink-2">{t("figures.state.partial")}</span>}
    </>
  );
}

/**
 * One figure as text: a link to its source records, "—" with the reason when it is unavailable
 * (never a zero), and a mark when the period is still open.
 */
export function FigureValue({ figure, part = "value" }: { figure: Figure; part?: FigurePart }) {
  const format = useFigureFormat();
  const raw = part === "value" ? figure.value : figure[part];
  const text = part === "value" ? format.value(figure) : format.number(raw, 2);
  return (
    <span className="flex flex-col gap-1">
      <span className="font-mono tabular-nums">
        <FigureLink target={raw === null ? null : partTarget(figure, part)}>{text}</FigureLink>
      </span>
      {part === "value" && <FigureNotes figure={figure} />}
    </span>
  );
}
