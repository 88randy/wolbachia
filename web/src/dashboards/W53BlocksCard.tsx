import { useTranslation } from "react-i18next";
import { ChartSection } from "@/components/kit/ChartSection";
import { EmptyState } from "../ui/EmptyState";
import { W53BlockPager } from "./W53BlockPager";
import { W53BlocksChart } from "./W53BlocksChart";
import type { W53Dashboard } from "./w53-query";
import { useW53BlockTable } from "./use-w53-block-table";
import { useW53TableDisclosure } from "./use-w53-table-disclosure";

interface W53BlocksCardProps {
  blocks: W53Dashboard["blocks"];
  page: number;
  onPage: (page: number) => void;
}

/** The block chart (this server page) with its linked table, pager and exclusion rule. */
export function W53BlocksCard({ blocks, page, onPage }: W53BlocksCardProps) {
  const { t } = useTranslation();
  const table = useW53BlockTable(blocks.results);
  const { isOpen, toggle } = useW53TableDisclosure();
  const empty = blocks.count === 0 ? "analytics.w53.emptyWeek" : "analytics.w53.emptyPage";
  return (
    <ChartSection
      id="entomology-blocks"
      title={t("analytics.w53.blocksTitle")}
      description={t("analytics.w53.exclusionNote")}
      chart={<W53BlocksChart blocks={blocks.results} />}
      table={{ ...table, open: isOpen, onOpenChange: toggle }}
    >
      {blocks.results.length === 0 && <EmptyState kind="noResults" message={t(empty)} />}
      <W53BlockPager blocks={blocks} page={page} onPage={onPage} />
    </ChartSection>
  );
}
