import { useTranslation } from "react-i18next";
import { StatusBadge } from "../../components/kit/StatusBadge";
import { DataTable } from "../../data-table/DataTable";
import { FilterBar } from "../../data-table/FilterBar";
import { useCenterColumns } from "../../data-table/center-column";
import type { DataTableColumn } from "../../data-table/table-types";
import { useFormatDateTime } from "../../format/use-format-date-time";
import { ACCESS_TABLE, accessOptions } from "../reg-queries";
import type { AccessRow } from "../reg-queries";
import { useRegList } from "../use-reg-list";

type Column = DataTableColumn<AccessRow>;

function useWhatColumns(): Column[] {
  const { t } = useTranslation();
  return [
    {
      id: "target",
      headerKey: "regulatory.access.col.target",
      cell: (row) => row.target_name ?? t("regulatory.common.none"),
    },
    {
      id: "origin",
      headerKey: "regulatory.access.col.origin",
      cell: (row) => t(`regulatory.access.origin.${row.origin}`),
    },
    {
      id: "result",
      headerKey: "regulatory.access.col.result",
      cell: (row) => <StatusBadge domain="accessResult" state={row.result} />,
    },
  ];
}

function useAccessColumns(): Column[] {
  const { t } = useTranslation();
  const formatDateTime = useFormatDateTime();
  const base: Column[] = [
    {
      id: "when",
      headerKey: "regulatory.access.col.when",
      cell: (row) => formatDateTime(row.created_at),
    },
    {
      id: "who",
      headerKey: "regulatory.access.col.who",
      cell: (row) => row.actor_name ?? t("regulatory.access.system"),
    },
    {
      id: "action",
      headerKey: "regulatory.access.col.action",
      cell: (row) => t(`regulatory.access.action.${row.action}`),
    },
    ...useWhatColumns(),
  ];
  return useCenterColumns(base, (row) => row.center_id, { after: "who" });
}

/** W60, access: who viewed or changed personal data. Read only, names instead of ids. */
export function AccessTab() {
  const { t } = useTranslation();
  const { controller, data } = useRegList(ACCESS_TABLE, accessOptions);
  return (
    <>
      <FilterBar controller={controller} />
      <DataTable
        density="compact"
        caption={t("regulatory.access.tab.access")}
        columns={useAccessColumns()}
        getRowId={(row) => row.id}
        controller={controller}
        data={data}
      />
    </>
  );
}
