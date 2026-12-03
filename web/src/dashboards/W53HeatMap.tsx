import { useTranslation } from "react-i18next";
import { heatMax } from "./heat-levels";
import { W53HeatLegend } from "./W53HeatLegend";
import { W53HeatTile } from "./W53HeatTile";
import type { W53Block } from "./w53-query";

/**
 * Blocks of this page as tiles: color, pattern and the written value say the level; each tile
 * opens the block in the side panel.
 */
export function W53HeatMap({ blocks }: { blocks: readonly W53Block[] }) {
  const { t } = useTranslation();
  const max = heatMax(blocks.map((block) => block.eggs_per_counted.value));
  return (
    <div className="flex flex-col gap-3">
      <W53HeatLegend />
      <p className="m-0 text-caption text-ink-2">{t("analytics.w53.heatHint")}</p>
      <ul
        aria-label={t("analytics.w53.heatLabel")}
        className="m-0 grid list-none grid-cols-2 gap-2 p-0 sm:grid-cols-3 xl:grid-cols-4"
      >
        {blocks.map((block) => (
          <W53HeatTile key={block.block_id} block={block} max={max} />
        ))}
      </ul>
    </div>
  );
}
