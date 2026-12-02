import type { Figure } from "./figure-query";
import { partTarget } from "./figure-link";
import type { FigurePart } from "./figure-link";
import { FigureLink } from "./FigureLink";
import { FigureNotes } from "./FigureNotes";
import { useFigureFormat } from "./use-figure-format";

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
