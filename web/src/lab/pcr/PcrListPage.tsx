import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Building2, Plus } from "lucide-react";
import { useTranslation } from "react-i18next";
import { ListPage } from "../../components/kit/ListPage";
import { QuickViewButton } from "../../components/kit/QuickViewButton";
import { usePeek } from "../../components/kit/use-peek";
import { DataTable } from "../../data-table/DataTable";
import { FilterBar } from "../../data-table/FilterBar";
import { pageTableData } from "../../data-table/table-data";
import { useTableUrlState } from "../../data-table/use-table-url-state";
import { useCan } from "../../session/use-can";
import { buttonVariants } from "../../ui/button-variants";
import { useLabScope } from "../use-lab-scope";
import { PCR_MANAGE, PCR_TABLE, pcrListOptions } from "./pcr-api";
import { PcrQuickView } from "./PcrQuickView";
import { usePcrColumns } from "./use-pcr-columns";

/** Tab counts: every status, and "Todas" without the voided ones (they are behind the toggle). */
function quickCountsOf(counts: Readonly<Record<string, number>>) {
  const live = Object.entries(counts).filter(([status]) => status !== "voided");
  return { ...counts, "": live.reduce((sum, [, value]) => sum + value, 0) };
}

function PcrActions() {
  const { t } = useTranslation();
  if (!useCan()(PCR_MANAGE)) return null;
  return (
    <>
      <Link to="/lab/pcr/labs" className={buttonVariants({ variant: "secondary" })}>
        <Building2 aria-hidden="true" className="size-4" />
        {t("pcr.list.labs")}
      </Link>
      <Link to="/lab/pcr/new" className={buttonVariants({ variant: "primary" })}>
        <Plus aria-hidden="true" className="size-4" />
        {t("pcr.list.new")}
      </Link>
    </>
  );
}

/** "Pruebas PCR" on the list template: row click opens the quick view, the code the record. */
export function PcrListPage() {
  const { t } = useTranslation();
  const peek = usePeek();
  const controller = useTableUrlState(PCR_TABLE);
  const query = useQuery(pcrListOptions(useLabScope(), controller.state));
  const counts = query.data?.status_counts;
  return (
    <ListPage
      title={t("pcr.list.title")}
      description={t("pcr.list.description")}
      actions={<PcrActions />}
      quickView={<PcrQuickView rows={query.data?.results ?? []} isLoading={query.isLoading} />}
    >
      <FilterBar controller={controller} quickCounts={counts && quickCountsOf(counts)} />
      <DataTable
        density="compact"
        caption={t("pcr.list.title")}
        columns={usePcrColumns()}
        getRowId={(row) => row.id}
        rowLink={(row) => peek.linkFor(row.code)}
        rowActions={(row) => <QuickViewButton code={row.code} />}
        controller={controller}
        data={pageTableData(query, controller.state.page, PCR_TABLE.pageSize)}
      />
    </ListPage>
  );
}
