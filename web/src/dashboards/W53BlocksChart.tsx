import { useTranslation } from "react-i18next";
import { W53BlockBar } from "./W53BlockBar";
import { W53ChartTable } from "./W53ChartTable";
import type { W53Block } from "./w53-query";

export function W53BlocksChart({ blocks }: { blocks: readonly W53Block[] }) {
  const { t } = useTranslation();
  const maximum = Math.max(0, ...blocks.map((block) => block.eggs_per_counted.value ?? 0));
  return (
    <div className="flex flex-col gap-3">
      <p className="m-0 text-sm text-ink-2">{t("analytics.w53.average")}</p>
      <ol
        aria-label={t("analytics.w53.chartLabel")}
        className="m-0 flex list-none flex-col gap-1 p-0"
      >
        {blocks.map((block) => (
          <W53BlockBar key={block.block_id} block={block} maximum={maximum} />
        ))}
      </ol>
      <W53ChartTable blocks={blocks} />
    </div>
  );
}
