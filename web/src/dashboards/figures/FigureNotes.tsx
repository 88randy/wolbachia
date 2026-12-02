import { useTranslation } from "react-i18next";
import type { Figure } from "./figure-query";
import { figureReasonKey } from "./figure-reason";
import { useFigureFormat } from "./use-figure-format";

/** Why there is no value, the Wilson interval when the API sends one, and the open-period mark. */
export function FigureNotes({ figure }: { figure: Figure }) {
  const { t } = useTranslation();
  const format = useFigureFormat();
  const bounds = figure.confidence_interval;
  const hasInterval = bounds?.lower != null && bounds.upper != null;
  return (
    <>
      {figure.reason && (
        <span className="max-w-56 text-caption whitespace-normal text-ink-2">
          {t(figureReasonKey(figure.reason))}
        </span>
      )}
      {hasInterval && (
        <span className="text-caption text-ink-2">
          {t("figures.value.interval")}: {format.number(bounds.lower, 1)}–
          {format.number(bounds.upper, 1)} %
        </span>
      )}
      {figure.partial && (
        <span className="text-caption text-ink-2">{t("figures.state.partial")}</span>
      )}
    </>
  );
}
