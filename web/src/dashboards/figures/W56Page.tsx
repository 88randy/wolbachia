import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { DashboardMeta } from "@/components/kit/DashboardMeta";
import { DashboardPage } from "@/components/kit/DashboardPage";
import { useCan } from "../../session/use-can";
import { InlineNotice } from "../../ui/InlineNotice";
import { ENTOMOLOGY_READ } from "../permissions";
import { W54FilterBar } from "../prevalence/W54FilterBar";
import type { FigureComparison } from "./figure-query";
import { FIGURE_FILTER_OPTIONS } from "./use-figure-filters";
import { useW56Page } from "./use-w56-page";
import { W56Controls } from "./W56Controls";
import { W56Results } from "./W56Results";

function W56Meta({ comparison }: { comparison: FigureComparison | undefined }) {
  const { t } = useTranslation();
  const can = useCan();
  const partial = comparison?.results.some((row) => row.figure.partial) ?? false;
  return (
    <DashboardMeta cutoff={comparison?.cutoff} note={partial && t("figures.state.partial")}>
      {can(ENTOMOLOGY_READ) && (
        <Link to="/dashboards/comparison/laboratory" className="text-action underline">
          {t("figures.w56.laboratory")}
        </Link>
      )}
    </DashboardMeta>
  );
}

/** W56: one metric across centers or quadrants, with the preceding window and every source. */
export function W56Page() {
  const { t } = useTranslation();
  const page = useW56Page();
  const controls = <W56Controls {...page} />;
  const filters = { filters: page.filters, change: page.change, options: FIGURE_FILTER_OPTIONS };
  return (
    <DashboardPage
      title={t("comparison.title")}
      description={t("comparison.description")}
      meta={<W56Meta comparison={page.query.data} />}
      filters={<W54FilterBar {...filters} leading={controls} />}
    >
      {page.metric === undefined ? (
        <InlineNotice tone="info">
          <p>{t("figures.w56.noMetrics")}</p>
        </InlineNotice>
      ) : (
        <W56Results query={page.query} page={page.page} go={page.go} />
      )}
    </DashboardPage>
  );
}
