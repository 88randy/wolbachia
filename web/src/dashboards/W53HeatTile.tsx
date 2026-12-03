import { useTranslation } from "react-i18next";
import { HEAT_LABELS } from "./w53-labels";
import { heatLevel, HEAT_BACKGROUND } from "./heat-levels";
import { W53FigureLink } from "./W53FigureLink";
import { W53MetricValue } from "./W53MetricValue";
import type { W53Block } from "./w53-query";

const CHIP = "w-fit rounded bg-surface px-1.5 font-mono text-caption text-ink tabular-nums";
const TILE =
  "flex min-h-16 flex-col justify-between gap-1 rounded-lg border border-line-strong p-2 no-underline outline-offset-2 focus-visible:outline-2 focus-visible:outline-action";

/** One block: code and average written on solid chips over the level's color and pattern. */
export function W53HeatTile({ block, max }: { block: W53Block; max: number }) {
  const { t } = useTranslation();
  const level = heatLevel(block.eggs_per_counted.value, max);
  return (
    <li>
      <W53FigureLink block={block} className={TILE} style={{ background: HEAT_BACKGROUND[level] }}>
        <span className={`${CHIP} font-semibold`}>{block.block_code}</span>
        <span className={CHIP}>
          <W53MetricValue metric={block.eggs_per_counted} />
          <span className="sr-only">{` · ${t(HEAT_LABELS[level])}`}</span>
        </span>
      </W53FigureLink>
    </li>
  );
}
