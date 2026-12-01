/* eslint-disable max-lines-per-function -- presentational JSX of a screen; splitting it into one-use fragments would hurt readability. */
import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { PageFrame } from "../../components/templates/PageFrame";
import { PageHeader } from "../../components/templates/PageHeader";
import { useFormatDateTime } from "../../format/use-format-date-time";
import { useCan } from "../../session/use-can";
import { useDocumentTitle } from "../../shell/use-document-title";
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
  const format = useFormatDateTime();
  const can = useCan();
  const page = useW56Page();
  const title = t("comparison.title");
  useDocumentTitle(title);
  const cutoff = page.query.data?.cutoff;
  return (
    <PageFrame>
      <PageHeader
        title={title}
        description={t("comparison.description")}
        actions={
          <span className="flex flex-wrap items-center gap-4 text-xs text-ink-2">
            {cutoff && t("analytics.cutoff", { date: format(cutoff) })}
            {can(ENTOMOLOGY_READ) && (
              <Link
                to="/dashboards/comparison/laboratory"
                className="text-action underline underline-offset-2"
              >
                {t("figures.w56.laboratory")}
              </Link>
            )}
          </span>
        }
      />
      <W56Controls metrics={page.metrics} metric={page.metric} group={page.group} go={page.go} />
      <W54FilterBar filters={page.filters} change={page.change} options={FIGURE_FILTER_OPTIONS} />
      {page.metric === undefined ? (
        <InlineNotice tone="info">
          <p>{t("figures.w56.noMetrics")}</p>
        </InlineNotice>
      ) : (
        <W56Results query={page.query} page={page.page} go={page.go} />
      )}
    </PageFrame>
  );
}
