import { useQuery } from "@tanstack/react-query";
import type { Schemas } from "@wolbachia/api-client";
import { useTranslation } from "react-i18next";
import { DataTable } from "../data-table/DataTable";
import { pageTableData } from "../data-table/table-data";
import type { DataTableColumn } from "../data-table/table-types";
import { useTableUrlState } from "../data-table/use-table-url-state";
import { useFormatDateTime } from "../format/use-format-date-time";
import { DRILL_PAGE_SIZE, drillReadingsOptions } from "./drilldown-query";
import type { DrillScope } from "./drilldown-query";
import { DRILL_TABLE } from "./drilldown-table";

interface ReadingsProps {
  scope: DrillScope;
  block: Schemas["Block"];
  point: Schemas["SamplingPoint"];
  week: string;
}
export function DrillReadings({ scope, block, point, week }: ReadingsProps) {
  const { t } = useTranslation();
  const format = useFormatDateTime();
  const controller = useTableUrlState(DRILL_TABLE);
  const query = useQuery(
    drillReadingsOptions(scope, { point: point.id, week, page: controller.state.page }),
  );
  const columns: DataTableColumn<Schemas["Reading"]>[] = [
    {
      id: "device_time",
      headerKey: "analytics.w53.reading",
      cell: (reading) => format(reading.device_time),
      link: (reading) => ({
        to: "/dashboards/entomology/blocks/$blockCode",
        params: { blockCode: block.code },
        search: { week, block: block.id, point: point.code, reading: reading.id },
      }),
    },
  ];
  return (
    <DataTable
      caption={t("analytics.w53.readingsTitle", { point: point.code })}
      columns={columns}
      getRowId={(reading) => reading.id}
      controller={controller}
      data={pageTableData(query, controller.state.page, DRILL_PAGE_SIZE)}
    />
  );
}
