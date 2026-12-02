import { useTranslation } from "react-i18next";
import { usePeek } from "../../components/kit/use-peek";
import { DataTable } from "../../data-table/DataTable";
import { FilterBar } from "../../data-table/FilterBar";
import { pageTableData } from "../../data-table/table-data";
import type { TableController } from "../../data-table/table-types";
import { DEVICES_PAGE_SIZE } from "./devices-query";
import type { ReleaseDevice } from "./devices-query";
import type { useDevicesQuery } from "./use-devices-query";
import { useDeviceColumns } from "./use-device-columns";

const getDeviceId = (row: ReleaseDevice): string => row.id;

interface Props {
  controller: TableController;
  query: ReturnType<typeof useDevicesQuery>["query"];
  /** "Cambiar estado" in the row menu; absent without `permit.manage` (hidden, not disabled). */
  onChange?: ((device: ReleaseDevice) => void) | undefined;
}

/** Filter bar and server-paged table of release devices; a row opens its quick view. */
export function DevicesTable({ controller, query, onChange }: Props) {
  const { t } = useTranslation();
  const peek = usePeek();
  return (
    <>
      <FilterBar controller={controller} />
      <DataTable
        density="compact"
        caption={t("releases.devices.caption")}
        columns={useDeviceColumns()}
        getRowId={getDeviceId}
        controller={controller}
        data={pageTableData(query, controller.state.page, DEVICES_PAGE_SIZE)}
        rowLink={(row) => peek.linkFor(row.code)}
        {...(onChange && {
          rowMenu: (row: ReleaseDevice) => [
            {
              id: "status",
              label: t("releases.devices.changeStatus"),
              onSelect: () => {
                onChange(row);
              },
            },
          ],
        })}
      />
    </>
  );
}
