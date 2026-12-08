import { unitLabel } from "./unit-label";
import { StatusBadge } from "@/components/kit/StatusBadge";
import { EmptyValue } from "../ui/EmptyValue";
import type { MessageKey } from "@wolbachia/i18n";
import { useTranslation } from "react-i18next";
import type { DataTableColumn } from "../data-table/table-types";
import type { InventoryKind, InventoryRecord } from "./inventory-links";
import { useFormatDateTime } from "../format/use-format-date-time";
import { blockerKeys } from "./inventory-fields";
import { inventoryRecordLink } from "./inventory-links";
import { formatInventoryQuantity } from "./format-inventory-quantity";
import { formatCalendarDate } from "../format/format-date";
import { useLanguage } from "../i18n/use-language";
import { useCan } from "../session/use-can";
import { useSearch } from "@tanstack/react-router";
import { useInventoryContext } from "./use-inventory-context";
type Column = DataTableColumn<InventoryRecord>;
type Context = {
  t: (key: MessageKey) => string;
  format: ReturnType<typeof useFormatDateTime>;
  language: ReturnType<typeof useLanguage>["language"];
  canReadLocation: boolean;
  custody: boolean;
};
function identityColumns(kind: InventoryKind, search: Record<string, string>): Column[] {
  return [
    {
      id: "code",
      headerKey: "inventory.field.code",
      cell: (row) => <span className="whitespace-nowrap">{row.code}</span>,
      link: (row) => ({ ...inventoryRecordLink(kind, row.code), search }),
    },
    {
      id: "name",
      headerKey: "inventory.field.name",
      cell: (row) =>
        "label" in row ? row.label : "name" in row ? row.name : row.supply_version.label,
    },
  ];
}
function statusColumn(t: Context["t"]): Column {
  return {
    id: "status",
    headerKey: "inventory.field.status",
    cell: (row) => {
      if ("status" in row) return <StatusBadge domain="lot" state={row.status} />;
      return "is_active" in row
        ? t(row.is_active ? "inventory.status.active" : "inventory.status.inactive")
        : null;
    },
  };
}
function lotQuantity({ language, t, canReadLocation, custody }: Context): Column {
  return {
    id: "quantity",
    headerKey: custody ? "inventory.field.admissionQuantity" : "inventory.field.quantity",
    align: "end",
    cell: (row) =>
      "quantity" in row && row.quantity
        ? formatInventoryQuantity(row.quantity, language)
        : t("inventory.state.unconfigured"),
    link: (row) =>
      !custody &&
      "admission_id" in row &&
      row.admission_id &&
      row.location_version &&
      canReadLocation
        ? {
            to: "/inventory/locations/$code",
            params: { code: row.location_version.code },
            search: { center: row.center, view: "movements", lot: row.id },
          }
        : undefined,
  };
}
const labelColumn: Column = {
  id: "label_state",
  headerKey: "labelFlow.filter.field",
  cell: (row) =>
    "label_state" in row && row.label_state ? (
      <StatusBadge domain="labelState" state={row.label_state} />
    ) : (
      <EmptyValue />
    ),
};
function lotColumns(context: Context): Column[] {
  const { t, format, language } = context;
  return [
    {
      id: "expiry",
      headerKey: "inventory.field.expiry",
      cell: (row) => {
        if ("expiry_date" in row && row.expiry_date)
          return formatCalendarDate(row.expiry_date, language);
        return "expiry" in row && row.expiry ? format(row.expiry) : <EmptyValue />;
      },
    },
    lotQuantity(context),
    statusColumn(t),
    labelColumn,
    {
      id: "blocked_by",
      headerKey: "inventory.field.blocker",
      cell: (row) => ("blocked_by" in row ? <BlockerText row={row} t={t} /> : null),
    },
  ];
}
/** One line: the first blocker and "+N"; the full list is the cell's tooltip and the quick view. */
function BlockerText({ row, t }: { row: { blocked_by: { reason: string }[] }; t: Context["t"] }) {
  const texts = row.blocked_by.map((item) =>
    t(blockerKeys[item.reason] ?? "inventory.blocker.unknown"),
  );
  if (texts.length === 0) return null;
  return (
    <span title={texts.join(" ")} className="block max-w-80 truncate">
      {texts[0]}
      {texts.length > 1 && ` +${String(texts.length - 1)}`}
    </span>
  );
}
function locationSafety(row: InventoryRecord, t: Context["t"]) {
  if (!("is_insecticide_free" in row)) return null;
  const key =
    row.is_insecticide_free === null
      ? "inventory.state.unconfigured"
      : row.is_insecticide_free
        ? "inventory.option.yes"
        : "inventory.option.no";
  return t(key);
}
function locationColumns(t: Context["t"]): Column[] {
  return [
    {
      id: "owner",
      headerKey: "inventory.field.owner",
      cell: (row) => ("owner_label" in row ? row.owner_label : null),
    },
    {
      id: "coordinates",
      headerKey: "inventory.map.coordinates",
      cell: (row) => ("geometry" in row ? row.geometry.coordinates.join(", ") : null),
    },
    {
      id: "kind",
      headerKey: "inventory.field.kind",
      cell: (row) => ("kind" in row ? t(`inventory.option.${row.kind}`) : null),
    },
    {
      id: "safety",
      headerKey: "inventory.field.isInsecticideFree",
      cell: (row) => locationSafety(row, t),
    },
  ];
}
export function useInventoryColumns(kind: InventoryKind): Column[] {
  const { t } = useTranslation();
  const format = useFormatDateTime();
  const { language } = useLanguage();
  const canReadLocation = useCan()("location.read");
  const custody = useInventoryContext().readContext.mode === "custody";
  const search = Object.fromEntries(
    Object.entries(useSearch({ strict: false })).filter(
      (entry): entry is [string, string] => typeof entry[1] === "string",
    ),
  );
  const columns = identityColumns(kind, search);
  if (kind === "lots")
    return [...columns, ...lotColumns({ t, format, language, canReadLocation, custody })];
  if (kind === "locations") return [...columns, ...locationColumns(t)];
  return [
    ...columns,
    {
      id: "unit",
      headerKey: "inventory.field.unit",
      cell: (row: InventoryRecord) => ("unit" in row ? unitLabel(t, row.unit) : null),
    },
    statusColumn(t),
  ];
}
