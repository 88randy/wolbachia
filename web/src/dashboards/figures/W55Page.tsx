import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { useApiClient } from "../../api/ApiClientProvider";
import { PageFrame } from "../../components/templates/PageFrame";
import { PageHeader } from "../../components/templates/PageHeader";
import { useFormatDateTime } from "../../format/use-format-date-time";
import { useSessionIdentity } from "../../session/use-session-identity";
import { useDocumentTitle } from "../../shell/use-document-title";
import { W54FilterBar } from "../prevalence/W54FilterBar";
import { operationsOptions } from "./figure-query";
import { FIGURE_FILTER_OPTIONS, useFigureFilters } from "./use-figure-filters";
import { W55Results } from "./W55Results";

/** W55: operations figures with their denominators, reasons and source lists. */
export function W55Page() {
  const { t } = useTranslation();
  const client = useApiClient();
  const identity = useSessionIdentity();
  const format = useFormatDateTime();
  const { filters, change, today } = useFigureFilters("/dashboards/operations");
  const query = useQuery(operationsOptions(client, identity, { filters, today }));
  const title = t("analytics.dashboards.operations.title");
  useDocumentTitle(title);
  return (
    <PageFrame>
      <PageHeader
        title={title}
        description={t("analytics.dashboards.operations.description")}
        actions={
          query.data ? (
            <span className="text-xs text-ink-2">
              {t("analytics.cutoff", { date: format(query.data.cutoff) })}
            </span>
          ) : undefined
        }
      />
      <W54FilterBar filters={filters} change={change} options={FIGURE_FILTER_OPTIONS} />
      <W55Results query={query} />
    </PageFrame>
  );
}
