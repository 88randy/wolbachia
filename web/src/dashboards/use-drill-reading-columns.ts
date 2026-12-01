import { useSearch } from "@tanstack/react-router";
import type { Schemas } from "@wolbachia/api-client";
import type { DataTableColumn } from "../data-table/table-types";
import { useFormatDateTime } from "../format/use-format-date-time";
import { drillOriginSearch } from "./drilldown-search";

export function useDrillReadingColumns(
  blockCode: string,
  pointCode: string,
  week: string,
): DataTableColumn<Schemas["Reading"]>[] {
  const format = useFormatDateTime();
  const search = drillOriginSearch(useSearch({ strict: false }), week);
  return [
    {
      id: "device_time",
      headerKey: "analytics.w53.reading",
      cell: (reading) => format(reading.device_time),
      link: (reading) => ({
        to: "/dashboards/entomology/blocks/$blockCode",
        params: { blockCode },
        search: {
          ...search,
          point: pointCode,
          reading: reading.id,
          reading_time: reading.device_time,
        },
      }),
    },
  ];
}
