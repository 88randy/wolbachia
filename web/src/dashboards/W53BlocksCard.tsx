import { LineChart } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Card } from "../ui/Card";
import { StateFrame } from "../ui/StateFrame";
import { W53BlockPager } from "./W53BlockPager";
import { W53BlocksChart } from "./W53BlocksChart";
import type { W53Dashboard } from "./w53-query";

interface W53BlocksCardProps {
  blocks: W53Dashboard["blocks"];
  page: number;
  onPage: (page: number) => void;
}

export function W53BlocksCard({ blocks, page, onPage }: W53BlocksCardProps) {
  const { t } = useTranslation();
  return (
    <Card title={t("analytics.w53.blocksTitle")} titleId="entomology-blocks">
      {blocks.results.length > 0 ? (
        <W53BlocksChart blocks={blocks.results} />
      ) : (
        <StateFrame
          icon={LineChart}
          message={t(blocks.count === 0 ? "analytics.w53.emptyWeek" : "analytics.w53.emptyPage")}
        >
          <p>{t("analytics.w53.emptyHint")}</p>
        </StateFrame>
      )}
      <W53BlockPager blocks={blocks} page={page} onPage={onPage} />
      <p className="mt-4 text-xs text-ink-2">{t("analytics.w53.exclusionNote")}</p>
    </Card>
  );
}
