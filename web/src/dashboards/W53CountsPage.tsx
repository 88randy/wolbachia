import type { Schemas } from "@wolbachia/api-client";
import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { DataTable } from "../data-table/DataTable";
import { pageTableData } from "../data-table/table-data";
import type { DataTableColumn } from "../data-table/table-types";
import { useFormatDateTime } from "../format/use-format-date-time";
import { useLanguage } from "../i18n/use-language";
import { BagCodeLink } from "../lab/trace/BagCodeLink";
import { W53CountStatus } from "./W53CountStatus";
import { DrillFrame } from "./DrillFrame";
import { DRILL_PAGE_SIZE } from "./drilldown-query";
import { useW53Counts } from "./use-w53-counts";

function historyColumns(
  format: ReturnType<typeof useFormatDateTime>,
): DataTableColumn<Schemas["LabCount"]>[] {
  return [
    {
      id: "created_at",
      headerKey: "lab.history.time",
      cell: (count) => <time dateTime={count.created_at}>{format(count.created_at)}</time>,
    },
    {
      id: "created_by",
      headerKey: "lab.history.author",
      cell: (count) => count.created_by_name ?? "—",
    },
  ];
}

function useCountColumns(): DataTableColumn<Schemas["LabCount"]>[] {
  const format = useFormatDateTime();
  const { language } = useLanguage();
  const number = useMemo(() => new Intl.NumberFormat(language), [language]);
  return [
    {
      id: "bag_code",
      headerKey: "analytics.w53.bag",
      cell: (count) => (count.bag_code ? <BagCodeLink code={count.bag_code} /> : "—"),
    },
    {
      id: "value",
      headerKey: "analytics.w53.labCount",
      align: "end",
      cell: (count) => number.format(count.value),
    },
    {
      id: "is_current",
      headerKey: "analytics.w53.countStatus",
      cell: (count) => <W53CountStatus isCurrent={Boolean(count.is_current)} />,
    },
    ...historyColumns(format),
  ];
}

/** W53 bag counts reuse the authoritative lab list, preserving the figure's exact filters. */
export function W53CountsPage() {
  const { t } = useTranslation();
  const { search, week, controller, query } = useW53Counts();
  const columns = useCountColumns();
  const title = search["code"]
    ? t("analytics.w53.bagTitle", { code: search["code"] })
    : t("analytics.w53.countsTitle");
  return (
    <DrillFrame title={title} week={week}>
      <DataTable
        density="compact"
        caption={t("analytics.w53.countsTitle")}
        columns={columns}
        getRowId={(count) => count.id}
        controller={controller}
        data={pageTableData(query, controller.state.page, DRILL_PAGE_SIZE)}
      />
    </DrillFrame>
  );
}
