import { useTranslation } from "react-i18next";
import type { DataTableColumn } from "../data-table/table-types";
import { useFormatDateTime } from "../format/use-format-date-time";
import { EmptyValue } from "../ui/EmptyValue";
import { EntomologyBandRanges } from "./EntomologyBandRanges";
import type { BandVersion } from "./entomology-bands-query";

export function useBandColumns(): DataTableColumn<BandVersion>[] {
  const { t } = useTranslation();
  const format = useFormatDateTime();
  return [
    { id: "revision", headerKey: "lab.col.revision", cell: (row) => row.revision },
    {
      id: "metric",
      headerKey: "rules.bands.metric",
      cell: (row) => t(`rules.bandMetric.${row.metric}`),
    },
    { id: "protocol", headerKey: "rules.bands.protocol", cell: (row) => row.protocol },
    {
      id: "bounds",
      headerKey: "rules.bands.ranges",
      cell: (row) => <EntomologyBandRanges bounds={row.bounds} />,
    },
    {
      id: "effective_from",
      headerKey: "rules.bands.effectiveFrom",
      cell: (row) => <time dateTime={row.effective_from}>{format(row.effective_from)}</time>,
    },
    {
      id: "created_by",
      headerKey: "rules.history.author",
      cell: (row) => row.created_by_name ?? <EmptyValue />,
    },
  ];
}
