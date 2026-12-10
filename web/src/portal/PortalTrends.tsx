import { useParams } from "@tanstack/react-router";
import { Download } from "lucide-react";
import { useTranslation } from "react-i18next";
import { ChartSection } from "@/components/kit/ChartSection";
import { Button } from "../ui/Button";
import { EmptyState } from "../ui/EmptyState";
import { PortalHero } from "./PortalHero";
import { PortalError, PortalLoading, PortalMissing } from "./PortalStates";
import { PortalTrendsChart } from "./PortalTrendsChart";
import { isPortalMissing, usePortalTrends } from "./portal-data";
import type { WeekRow } from "./portal-data";
import { usePortalWeekTable } from "./use-portal-tables";
import { downloadWeeksCsv } from "./weeks-csv";

function DownloadButton({ weeks }: { weeks: readonly WeekRow[] }) {
  const { t } = useTranslation();
  return (
    <Button
      variant="secondary"
      leadingIcon={<Download aria-hidden="true" />}
      onClick={() => {
        downloadWeeksCsv(weeks, {
          week: t("portal.trends.week"),
          releases: t("portal.trends.releases"),
          quantity: t("portal.trends.quantity"),
          suppressed: t("portal.state.suppressed"),
          noData: t("portal.card.noData"),
        });
      }}
    >
      {t("portal.trends.download")}
    </Button>
  );
}

function TrendsSection({ weeks }: { weeks: readonly WeekRow[] }) {
  const { t } = useTranslation();
  const table = usePortalWeekTable(weeks);
  return (
    <ChartSection
      title={t("portal.trends.title")}
      actions={weeks.length > 0 && <DownloadButton weeks={weeks} />}
      chart={weeks.some((week) => week.releases !== null) && <PortalTrendsChart weeks={weeks} />}
      table={{ ...table, title: t("portal.trends.tableTitle"), defaultOpen: true }}
    >
      {weeks.length === 0 && <EmptyState kind="noData" message={t("portal.trends.empty")} />}
      {weeks.some((week) => week.suppressed) && (
        <p className="m-0 text-label text-ink-2">{t("portal.state.suppressedHint")}</p>
      )}
    </ChartSection>
  );
}

/** W70: releases per week, as a bar chart with its table and a CSV of the same numbers. */
export function PortalTrends() {
  const { t } = useTranslation();
  const { orgSlug } = useParams({ strict: false });
  const query = usePortalTrends(orgSlug ?? "");
  if (query.isPending) return <PortalLoading />;
  if (query.isError)
    return isPortalMissing(query.error) ? (
      <PortalMissing title={t("portal.state.sectionOff")} />
    ) : (
      <PortalError onRetry={() => void query.refetch()} />
    );
  return (
    <div className="flex flex-col gap-6">
      <PortalHero
        cutoff={query.data.cutoff}
        period={query.data.period}
        title={t("portal.trends.title")}
        lead={t("portal.trends.lead")}
      />
      <TrendsSection weeks={query.data.weeks} />
    </div>
  );
}
