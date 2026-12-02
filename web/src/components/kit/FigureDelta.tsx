import { Tooltip } from "../../ui/Tooltip";

const TONE = { up: "text-success-fg", down: "text-critical-fg", flat: "text-ink-2" } as const;

/** A compact signed change ("+3 vs. S48"); the full sentence is its tooltip and accessible name. */
export function FigureDelta({
  short,
  full,
  tone = "flat",
}: {
  short: string;
  full: string;
  tone?: keyof typeof TONE;
}) {
  return (
    <Tooltip content={full}>
      <button
        type="button"
        aria-label={full}
        className={`w-max cursor-help rounded text-left text-caption tabular-nums ${TONE[tone]}`}
      >
        {short}
      </button>
    </Tooltip>
  );
}
