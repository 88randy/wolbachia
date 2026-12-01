import { useQuery } from "@tanstack/react-query";
import type { Schemas } from "@wolbachia/api-client";
import { useTranslation } from "react-i18next";
import { DataTable } from "../data-table/DataTable";
import { pageTableData } from "../data-table/table-data";
import type { DataTableColumn } from "../data-table/table-types";
import { useTableUrlState } from "../data-table/use-table-url-state";
import { DRILL_PAGE_SIZE, drillPointsOptions } from "./drilldown-query";
import type { DrillScope } from "./drilldown-query";
import { DRILL_TABLE } from "./drilldown-table";

function pointColumns(
  block: Schemas["Block"],
  week: string,
): DataTableColumn<Schemas["SamplingPoint"]>[] {
  return [
    {
      id: "code",
      headerKey: "analytics.w53.point",
      cell: (point) => point.code,
      link: (point) => ({
        to: "/dashboards/entomology/blocks/$blockCode",
        params: { blockCode: block.code },
        search: { week, block: block.id, point: point.code },
      }),
    },
  ];
}

export function DrillPoints({
  scope,
  block,
  week,
}: {
  scope: DrillScope;
  block: Schemas["Block"];
  week: string;
}) {
  const { t } = useTranslation();
  const controller = useTableUrlState(DRILL_TABLE);
  const query = useQuery(
    drillPointsOptions(scope, { block: block.id, page: controller.state.page }),
  );
  return (
    <DataTable
      caption={t("analytics.w53.pointsTitle", { block: block.code })}
      columns={pointColumns(block, week)}
      getRowId={(point) => point.id}
      controller={controller}
      data={pageTableData(query, controller.state.page, DRILL_PAGE_SIZE)}
    />
  );
}
