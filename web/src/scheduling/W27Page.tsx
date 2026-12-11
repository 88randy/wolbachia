import { useQuery } from "@tanstack/react-query";
import { Link, useSearch } from "@tanstack/react-router";
import { ArrowRight, Upload } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useApiClient } from "../api/ApiClientProvider";
import { ListPage } from "../components/kit/ListPage";
import { usePeek } from "../components/kit/use-peek";
import { DataTable } from "../data-table/DataTable";
import { FilterBar } from "../data-table/FilterBar";
import { pageTableData } from "../data-table/table-data";
import { useTableUrlState } from "../data-table/use-table-url-state";
import { useFormatCalendarDate } from "../format/use-formatters";
import { useCan } from "../session/use-can";
import { useMe } from "../session/use-me";
import { useSessionIdentity } from "../session/use-session-identity";
import { buttonVariants } from "../ui/button-variants";
import { EmptyState } from "../ui/EmptyState";
import { InfoHint } from "../ui/InfoHint";
import { risksOptions } from "./scheduling-queries";
import { RISK_PAGE_SIZE, RISK_TABLE, RISK_TABLE_SCOPE } from "./risk-table";
import { RiskQuickView } from "./RiskQuickView";
import { useRiskColumns } from "./use-risk-columns";
import { WeekSwitcher } from "./WeekSwitcher";
import { planningWeek, todayIn, weekNumberOf } from "./week-dates";
import { DEFAULT_TIME_ZONE } from "../format/time-zone";

function usePlanningWeek() {
  const me = useMe();
  const search: Record<string, string | undefined> = useSearch({ strict: false });
  const epiWeek = me.organization?.epi_week ?? "iso";
  const today = todayIn(me.organization?.timezone ?? DEFAULT_TIME_ZONE);
  const week = planningWeek(search["week"], today, epiWeek);
  return { week, number: weekNumberOf(week, epiWeek) };
}

function useRisks(week: string) {
  const controller = useTableUrlState(RISK_TABLE, RISK_TABLE_SCOPE);
  const scope = { client: useApiClient(), identity: useSessionIdentity() };
  const query = useQuery(
    risksOptions(scope, week, { state: controller.state, pageSize: RISK_PAGE_SIZE }),
  );
  return { controller, query };
}

function ImportLink({ week, variant }: { week: string; variant: "primary" | "secondary" }) {
  const { t } = useTranslation();
  return (
    <Link to="/quadrants/risk/import" search={{ week }} className={buttonVariants({ variant })}>
      <Upload aria-hidden="true" />
      {t("scheduling.risk.import")}
    </Link>
  );
}

/** Once the week has risk, the next step (assign quadrants) sits with the page actions. */
function RiskActions({ week, hasRisk }: { week: string; hasRisk: boolean }) {
  const { t } = useTranslation();
  const canImport = useCan()("risk_import.apply");
  return (
    <>
      <WeekSwitcher week={week} />
      {canImport && <ImportLink week={week} variant={hasRisk ? "secondary" : "primary"} />}
      {hasRisk && (
        <Link
          to="/quadrants/assignments"
          search={{ week }}
          className={buttonVariants({ variant: canImport ? "primary" : "secondary" })}
        >
          {t("scheduling.risk.goAssign")}
          <ArrowRight aria-hidden="true" />
        </Link>
      )}
    </>
  );
}

function RiskEmpty({ week }: { week: string }) {
  const { t } = useTranslation();
  const canImport = useCan()("risk_import.apply");
  const help = t(canImport ? "scheduling.risk.emptyHelp" : "scheduling.risk.emptyReadOnly");
  return (
    <EmptyState
      kind="noData"
      message={`${t("scheduling.risk.emptyTitle")}. ${help}`}
      action={canImport ? <ImportLink week={week} variant="primary" /> : undefined}
    />
  );
}

interface RiskListProps {
  week: string;
  controller: ReturnType<typeof useRisks>["controller"];
  query: ReturnType<typeof useRisks>["query"];
  columns: ReturnType<typeof useRiskColumns>;
  peek: ReturnType<typeof usePeek>;
}

function RiskList({ week, controller, query, columns, peek }: RiskListProps) {
  const { t } = useTranslation();
  const isEmpty = query.data?.count === 0 && Object.keys(controller.state.filters).length === 0;
  if (isEmpty) return <RiskEmpty week={week} />;
  return (
    <DataTable
      density="compact"
      caption={t("scheduling.risk.caption")}
      columns={columns}
      controller={controller}
      getRowId={(row) => row.id}
      data={pageTableData(query, controller.state.page, RISK_PAGE_SIZE)}
      rowLink={(row) => peek.linkFor(row.code)}
    />
  );
}

/** W27 on the list template: the risk category of every block for a week and where it comes from. */
export function W27Page() {
  const { t } = useTranslation();
  const formatDay = useFormatCalendarDate();
  const peek = usePeek();
  const { week, number } = usePlanningWeek();
  const { controller, query } = useRisks(week);
  const columns = useRiskColumns();
  const count = query.data?.count;
  return (
    <ListPage
      title={t("scheduling.risk.title", { week: number })}
      description={
        <>
          {t("scheduling.risk.description", { day: formatDay(week) })}
          <InfoHint text={t("scheduling.risk.hint")} />
        </>
      }
      actions={<RiskActions week={week} hasRisk={(count ?? 0) > 0} />}
      quickView={<RiskQuickView rows={query.data?.results ?? []} isLoading={query.isLoading} />}
    >
      <FilterBar controller={controller} />
      <RiskList {...{ week, controller, query, columns, peek }} />
    </ListPage>
  );
}
