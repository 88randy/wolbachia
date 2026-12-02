/* eslint-disable max-lines-per-function -- presentational JSX of a dashboard; splitting it into one-use fragments would hurt readability. */
import { useTranslation } from "react-i18next";
import { ChartSection } from "@/components/kit/ChartSection";
import { HorizontalBarChart } from "@/components/kit/HorizontalBarChart";
import { useLanguage } from "../i18n/use-language";
import { EmptyState } from "../ui/EmptyState";
import { W53BlockPager } from "./W53BlockPager";
import type { W53Dashboard } from "./w53-query";
import { useW53BlockTable } from "./use-w53-block-table";
import { useW53TableDisclosure } from "./use-w53-table-disclosure";

interface W53BlocksCardProps {
  blocks: W53Dashboard["blocks"];
  page: number;
  onPage: (page: number) => void;
}

/** Eggs per counted paddle by block (this server page), with its linked table and pager. */
export function W53BlocksCard({ blocks, page, onPage }: W53BlocksCardProps) {
  const { t } = useTranslation();
  const { language } = useLanguage();
  const table = useW53BlockTable(blocks.results);
  const disclosure = useW53TableDisclosure();
  const format = new Intl.NumberFormat(language, { maximumFractionDigits: 2 });
  const bars = blocks.results.flatMap((block) =>
    block.eggs_per_counted.value === null
      ? []
      : [{ name: block.block_code ?? "—", value: block.eggs_per_counted.value }],
  );
  return (
    <ChartSection
      id="entomology-blocks"
      title={t("analytics.w53.blocksTitle")}
      description={t("analytics.w53.average")}
      chart={
        bars.length > 0 && (
          <HorizontalBarChart
            bars={bars}
            ariaLabel={t("analytics.w53.chartLabel")}
            formatValue={(value) => format.format(value)}
          />
        )
      }
      table={{ ...table, open: disclosure.isOpen, onOpenChange: disclosure.toggle }}
    >
      {blocks.results.length === 0 && (
        <EmptyState
          kind="noResults"
          message={t(blocks.count === 0 ? "analytics.w53.emptyWeek" : "analytics.w53.emptyPage")}
        />
      )}
      <W53BlockPager blocks={blocks} page={page} onPage={onPage} />
      <p className="m-0 text-caption text-ink-2">{t("analytics.w53.exclusionNote")}</p>
    </ChartSection>
  );
}
