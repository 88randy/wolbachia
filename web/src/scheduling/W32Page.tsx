import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { useApiClient } from "../api/ApiClientProvider";
import type { Fact } from "../components/kit/FactList";
import { ListPage } from "../components/kit/ListPage";
import { RowQuickView } from "../components/kit/RowQuickView";
import { usePeek } from "../components/kit/use-peek";
import { DataTable } from "../data-table/DataTable";
import { FilterBar } from "../data-table/FilterBar";
import { pageTableData } from "../data-table/table-data";
import { useTableUrlState } from "../data-table/use-table-url-state";
import { useFormatDateTime } from "../format/use-format-date-time";
import { useFormatNumber } from "../format/use-formatters";
import { useCan } from "../session/use-can";
import { useSessionIdentity } from "../session/use-session-identity";
import { EmptyState } from "../ui/EmptyState";
import { InfoHint } from "../ui/InfoHint";
import { INTERVENTION_PAGE_SIZE, INTERVENTION_TABLE } from "./intervention-table";
import { NewInterventionDialog } from "./NewInterventionDialog";
import { interventionsOptions } from "./scheduling-queries";
import type { Intervention } from "./use-intervention-columns";
import {
  useInterventionColumns,
  useInterventionRange,
  useInterventionType,
} from "./use-intervention-columns";

function useInterventionFacts(): (row: Intervention) => Fact[] {
  const { t } = useTranslation();
  const format = useFormatDateTime();
  const formatNumber = useFormatNumber();
  const range = useInterventionRange();
  return (row) => [
    { id: "product", label: t("scheduling.intervention.product"), value: row.product },
    { id: "source", label: t("scheduling.intervention.institution"), value: row.source },
    { id: "dates", label: t("scheduling.intervention.dates"), value: range(row) },
    {
      id: "blocks",
      label: t("scheduling.intervention.blocks"),
      value: formatNumber(row.blocks.length),
    },
    { id: "author", label: t("scheduling.risk.createdBy"), value: row.created_by_name ?? "—" },
    { id: "created", label: t("scheduling.risk.createdAt"), value: format(row.created_at) },
  ];
}

function InterventionQuickView(props: { rows: readonly Intervention[]; isLoading: boolean }) {
  const { t } = useTranslation();
  return (
    <RowQuickView
      {...props}
      kind={t("scheduling.intervention.title")}
      codeOf={(row) => row.id}
      title={useInterventionType()}
      facts={useInterventionFacts()}
    />
  );
}

function InterventionEmpty({ canCreate }: { canCreate: boolean }) {
  const { t } = useTranslation();
  const help = canCreate
    ? "scheduling.intervention.emptyHelp"
    : "scheduling.intervention.emptyReadOnly";
  return (
    <EmptyState
      kind="noData"
      message={`${t("scheduling.intervention.empty")}. ${t(help)}`}
      action={canCreate ? <NewInterventionDialog variant="secondary" /> : undefined}
    />
  );
}

function useInterventionQuery(controller: ReturnType<typeof useTableUrlState>) {
  const scope = { client: useApiClient(), identity: useSessionIdentity() };
  return useQuery(
    interventionsOptions(scope, { state: controller.state, pageSize: INTERVENTION_PAGE_SIZE }),
  );
}

interface ListProps {
  controller: ReturnType<typeof useTableUrlState>;
  query: ReturnType<typeof useInterventionQuery>;
  columns: ReturnType<typeof useInterventionColumns>;
  peek: ReturnType<typeof usePeek>;
  canCreate: boolean;
}

function InterventionList({ controller, query, columns, peek, canCreate }: ListProps) {
  const { t } = useTranslation();
  const isEmpty = query.data?.count === 0 && Object.keys(controller.state.filters).length === 0;
  if (isEmpty) return <InterventionEmpty canCreate={canCreate} />;
  return (
    <DataTable
      density="compact"
      caption={t("scheduling.intervention.title")}
      columns={columns}
      controller={controller}
      getRowId={(row) => row.id}
      data={pageTableData(query, controller.state.page, INTERVENTION_PAGE_SIZE)}
      rowLink={(row) => peek.linkFor(row.id)}
    />
  );
}

/** W32: spraying, fogging or larvicide done by other institutions, so nobody repeats or contradicts it. */
export function W32Page() {
  const { t } = useTranslation();
  const peek = usePeek();
  const canCreate = useCan()("intervention.create");
  const controller = useTableUrlState(INTERVENTION_TABLE);
  const query = useInterventionQuery(controller);
  const columns = useInterventionColumns();
  const rows = query.data?.results ?? [];
  return (
    <ListPage
      title={t("scheduling.intervention.title")}
      description={
        <>
          {t("scheduling.intervention.description")}
          <InfoHint text={t("scheduling.intervention.hint")} />
        </>
      }
      actions={canCreate && <NewInterventionDialog />}
      quickView={<InterventionQuickView rows={rows} isLoading={query.isLoading} />}
    >
      <FilterBar controller={controller} />
      <InterventionList {...{ controller, query, columns, peek, canCreate }} />
    </ListPage>
  );
}
