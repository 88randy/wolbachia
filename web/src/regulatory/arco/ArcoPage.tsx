import { useTranslation } from "react-i18next";
import { ListPage } from "../../components/kit/ListPage";
import { DataTable } from "../../data-table/DataTable";
import { FilterBar } from "../../data-table/FilterBar";
import { useCan } from "../../session/use-can";
import { ARCO_TABLE, arcoOptions } from "../reg-queries";
import { useRegList } from "../use-reg-list";
import { ArcoCreateSheet } from "./ArcoCreateSheet";
import { ArcoRowActions } from "./ArcoRowActions";
import { useArcoColumns } from "./use-arco-columns";

/** W58: register, track and resolve ARCO requests. */
export function ArcoPage() {
  const { t } = useTranslation();
  const { controller, data } = useRegList(ARCO_TABLE, arcoOptions);
  const canManage = useCan()("arco_request.manage");
  return (
    <ListPage
      title={t("regulatory.arco.title")}
      description={t("regulatory.arco.description")}
      actions={canManage ? <ArcoCreateSheet /> : undefined}
    >
      <FilterBar controller={controller} />
      <DataTable
        density="compact"
        caption={t("regulatory.arco.title")}
        columns={useArcoColumns()}
        getRowId={(row) => row.id}
        controller={controller}
        data={data}
        rowActions={canManage ? (row) => <ArcoRowActions row={row} /> : undefined}
      />
    </ListPage>
  );
}
