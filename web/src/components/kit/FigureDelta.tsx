import { Tooltip } from "../../ui/Tooltip";

/**
 * A compact signed change ("+3 vs. S48") in a neutral tone: the sign and the words carry the
 * direction. The full sentence is its tooltip and completes its accessible name.
 */
export function FigureDelta({ short, full }: { short: string; full: string }) {
  return (
    <Tooltip content={full}>
      <button
        type="button"
        className="w-max cursor-help rounded text-left text-caption text-ink-2 tabular-nums"
      >
        {short}
        <span className="sr-only"> · {full}</span>
      </button>
    </Tooltip>
  );
}
