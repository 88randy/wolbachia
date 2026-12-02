/* eslint-disable max-lines-per-function -- presentational JSX of a dashboard; splitting it into one-use fragments would hurt readability. */
import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { DashboardMeta } from "@/components/kit/DashboardMeta";
import { DashboardPage } from "@/components/kit/DashboardPage";
import { useCan } from "../../session/use-can";
import { InlineNotice } from "../../ui/InlineNotice";
import { ENTOMOLOGY_READ } from "../permissions";
import { W54FilterBar } from "../prevalence/W54FilterBar";
import { FIGURE_FILTER_OPTIONS } from "./use-figure-filters";
import { useW56Page } from "./use-w56-page";
import { W56Controls } from "./W56Controls";
import { W56Results } from "./W56Results";

/** W56: one metric across centers or quadrants, with the preceding window and every source. */
export function W56Page() {
  const { t } = useTranslation();
  const can = useCan();
  const page = useW56Page();
  const controls = (
    <W56Controls metrics={page.metrics} metric={page.metric} group={page.group} go={page.go} />
  );
  return (
    <DashboardPage
      title={t("comparison.title")}
      description={t("comparison.description")}
      meta={
        <DashboardMeta cutoff={page.query.data?.cutoff}>
          {can(ENTOMOLOGY_READ) && (
            <Link to="/dashboards/comparison/laboratory" className="text-action underline">
              {t("figures.w56.laboratory")}
            </Link>
          )}
        </DashboardMeta>
      }
      filters={
        <W54FilterBar
          filters={page.filters}
          change={page.change}
          options={FIGURE_FILTER_OPTIONS}
          leading={controls}
        />
      }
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
