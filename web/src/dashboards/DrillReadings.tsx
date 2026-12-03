import { useQuery } from "@tanstack/react-query";
import type { Schemas } from "@wolbachia/api-client";
import { useTranslation } from "react-i18next";
import { DataTable } from "../data-table/DataTable";
import { pageTableData } from "../data-table/table-data";
import { useTableUrlState } from "../data-table/use-table-url-state";
import { DRILL_PAGE_SIZE, drillReadingsOptions } from "./drilldown-query";
import type { DrillScope } from "./drilldown-query";
import { DRILL_TABLE } from "./drilldown-table";
import { DRILL_URL_SCOPE } from "./drilldown-search";
import { useDrillReadingColumns } from "./use-drill-reading-columns";

interface ReadingsProps {
  scope: DrillScope;
  block: Schemas["Block"];
  point: Schemas["SamplingPoint"];
  week: string;
}
export function DrillReadings({ scope, block, point, week }: ReadingsProps) {
  const { t } = useTranslation();
  const controller = useTableUrlState(DRILL_TABLE, DRILL_URL_SCOPE);
  const query = useQuery(
    drillReadingsOptions(scope, { point: point.id, week, page: controller.state.page }),
  );
  const columns = useDrillReadingColumns(block.code, point.code, week);
  return (
    <DataTable
      density="compact"
      caption={t("analytics.w53.readingsTitle", { point: point.code })}
      columns={columns}
      getRowId={(reading) => reading.id}
      controller={controller}
      data={pageTableData(query, controller.state.page, DRILL_PAGE_SIZE)}
    />
  );
}
