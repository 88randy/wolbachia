import { StatusBadge } from "@/components/kit/StatusBadge";
import type { Schemas } from "@wolbachia/api-client";
import type { MessageKey } from "@wolbachia/i18n";
import type { DataTableColumn } from "../../data-table/table-types";
import { useTranslation } from "react-i18next";
import { useFormatDateTime } from "../../format/use-format-date-time";
import { useLanguage } from "../../i18n/use-language";
import { formatInventoryQuantity } from "../format-inventory-quantity";
type Column = DataTableColumn<Schemas["Condition"]>;
type Translate = (key: MessageKey) => string;
/** A decimal from the API ("15.000000") as the user reads it ("15", "15.5"), every digit kept. */
type FormatDecimal = (value: string) => string;
const METRICS = [
  {
    id: "temperature",
    key: "conditions.field.temperature",
    rangeKey: "conditions.field.allowedTemperature",
    value: "temperature_c",
    min: "temperature_min",
    max: "temperature_max",
  },
  {
    id: "humidity",
    key: "conditions.field.humidity",
    rangeKey: "conditions.field.allowedHumidity",
    value: "humidity_pct",
    min: "humidity_min",
    max: "humidity_max",
  },
] as const;
function rangeText(
  range: readonly [string | null | undefined, string | null | undefined],
  fallback: string,
  number: FormatDecimal,
) {
  const [min, max] = range;
  return min != null && max != null ? `${number(min)}–${number(max)}` : fallback;
}
function timeColumns(format: (instant: string) => string): Column[] {
  return [
    {
      id: "device_time",
      headerKey: "conditions.field.deviceTime",
      cell: (row) => format(row.device_time),
    },
    {
      id: "server_received_at",
      headerKey: "conditions.field.receivedTime",
      cell: (row) => format(row.server_received_at),
    },
  ];
}
function measurementColumns(fallback: string, number: FormatDecimal): Column[] {
  return METRICS.flatMap((metric): Column[] => [
    {
      id: metric.id,
      headerKey: metric.key,
      align: "end",
      cell: (row) => number(row[metric.value]),
    },
    {
      id: `${metric.id}_range`,
      headerKey: metric.rangeKey,
      cell: (row) =>
        rangeText([row.range?.[metric.min], row.range?.[metric.max]], fallback, number),
    },
  ]);
}
function policyColumns(t: Translate): Column[] {
  return [
    {
      id: "protocol",
      headerKey: "conditions.section.protocol",
      cell: (row) => (row.range ? row.range.name : t("conditions.state.noRange")),
    },
    {
      id: "slot",
      headerKey: "conditions.field.slot",
      cell: (row) =>
        row.slot == null
          ? t("conditions.state.noWindow")
          : t(row.slot === 0 ? "conditions.field.firstSlot" : "conditions.field.secondSlot"),
    },
  ];
}
function evaluationColumn(): Column {
  return {
    id: "evaluation",
    headerKey: "conditions.field.evaluation",
    cell: (row) => <StatusBadge domain="lotCondition" state={row.evaluation} />,
  };
}
export function useConditionColumns(): Column[] {
  const { t } = useTranslation();
  const format = useFormatDateTime();
  const { language } = useLanguage();
  const number = (value: string) => formatInventoryQuantity(value, language);
  return [
    ...timeColumns(format),
    ...measurementColumns(t("conditions.state.noRange"), number),
    ...policyColumns(t),
    evaluationColumn(),
  ];
}
