import { W53FigureLink } from "./W53FigureLink";
import { W53MetricValue } from "./W53MetricValue";
import type { W53Block } from "./w53-query";

const PLOT_WIDTH = 100;
const PLOT_HEIGHT = 8;

/** The bar's scale is visual only; its measured value comes unchanged from the backend. */
export function W53BlockBar({ block, maximum }: { block: W53Block; maximum: number }) {
  const value = block.eggs_per_counted.value;
  const width = value === null || maximum === 0 ? 0 : (value / maximum) * PLOT_WIDTH;
  return (
    <li>
      <W53FigureLink
        block={block}
        className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 rounded-lg p-2 text-ink no-underline hover:bg-tint"
      >
        <span className="text-sm font-medium">{block.block_code}</span>
        <span className="text-sm font-semibold tabular-nums">
          <W53MetricValue metric={block.eggs_per_counted} />
        </span>
        <svg
          viewBox={`0 0 ${String(PLOT_WIDTH)} ${String(PLOT_HEIGHT)}`}
          preserveAspectRatio="none"
          aria-hidden="true"
          className="col-span-2 h-3 w-full"
        >
          <rect width={PLOT_WIDTH} height={PLOT_HEIGHT} fill="var(--color-surface-muted)" />
          <rect width={width} height={PLOT_HEIGHT} fill="var(--color-action)" />
        </svg>
      </W53FigureLink>
    </li>
  );
}
