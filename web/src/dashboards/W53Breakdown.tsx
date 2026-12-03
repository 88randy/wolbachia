import { useTranslation } from "react-i18next";
import { BREAKDOWN_TITLES } from "./w53-labels";
import { ChartSection } from "@/components/kit/ChartSection";
import { EmptyState } from "../ui/EmptyState";
import { W53BlockPager } from "./W53BlockPager";
import { W53BreakdownBars } from "./W53BreakdownBars";
import { W53GroupToggle } from "./W53GroupToggle";
import type { W53Dashboard } from "./w53-query";
import type { W53Filters, W53Group } from "./w53-state";
import { useW53Breakdown } from "./use-w53-breakdown";

interface W53BreakdownProps {
  breakdown: W53Dashboard["breakdown"];
  filters: W53Filters;
  groups: readonly W53Group[];
  change: (next: W53Filters) => void;
}

/** Eggs per counted paddle by quadrant or center (one server page), with its table. */
export function W53Breakdown({ breakdown, filters, groups, change }: W53BreakdownProps) {
  const { t } = useTranslation();
  const { table, bars } = useW53Breakdown(breakdown);
  const title = t(BREAKDOWN_TITLES[breakdown.group_by]);
  return (
    <ChartSection
      id="entomology-breakdown"
      title={title}
      actions={<W53GroupToggle filters={filters} options={groups} change={change} />}
      chart={<W53BreakdownBars bars={bars} label={title} />}
      table={table}
    >
      {breakdown.count === 0 && (
        <EmptyState kind="noResults" message={t("analytics.w53.emptyWeek")} />
      )}
      <W53BlockPager
        blocks={breakdown}
        page={filters.breakdownPage}
        onPage={(breakdownPage) => {
          change({ ...filters, breakdownPage });
        }}
      />
    </ChartSection>
  );
}
