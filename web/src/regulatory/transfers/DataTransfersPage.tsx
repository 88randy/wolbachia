import { useTranslation } from "react-i18next";
import { ListPage } from "../../components/kit/ListPage";
import { DataTable } from "../../data-table/DataTable";
import { FilterBar } from "../../data-table/FilterBar";
import { useCan } from "../../session/use-can";
import { TRANSFER_TABLE, transferOptions } from "../reg-queries";
import type { TransferRow } from "../reg-queries";
import { useRegList } from "../use-reg-list";
import { TransferCreateSheet } from "./TransferCreateSheet";
import { TransferRevokeDialog } from "./TransferRevokeDialog";
import { useTransferColumns } from "./use-transfer-columns";

const isRevocable = (row: TransferRow) => row.status === "active" || row.status === "scheduled";

/** W59: authorizations for personal data leaving the platform. */
export function DataTransfersPage() {
  const { t } = useTranslation();
  const { controller, data } = useRegList(TRANSFER_TABLE, transferOptions);
  const canManage = useCan()("transfer_authorization.manage");
  return (
    <ListPage
      title={t("regulatory.transfers.title")}
      description={t("regulatory.transfers.description")}
      actions={canManage ? <TransferCreateSheet /> : undefined}
    >
      <FilterBar controller={controller} />
      <DataTable
        density="compact"
        caption={t("regulatory.transfers.title")}
        columns={useTransferColumns()}
        getRowId={(row) => row.id}
        controller={controller}
        data={data}
        rowActions={
          canManage
            ? (row) => (isRevocable(row) ? <TransferRevokeDialog row={row} /> : null)
            : undefined
        }
      />
    </ListPage>
  );
}
