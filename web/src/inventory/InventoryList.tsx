import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { ListPage } from "../components/kit/ListPage";
import { StatusBadge } from "../components/kit/StatusBadge";
import { InlineNotice } from "../ui/InlineNotice";
import { DataTable } from "../data-table/DataTable";
import { FilterBar } from "../data-table/FilterBar";
import { pageTableData } from "../data-table/table-data";
import { useTableUrlState } from "../data-table/use-table-url-state";
import { buildTableController } from "../data-table/table-controller";
import { applyPatch } from "../data-table/table-state";
import { useCenterColumns } from "../data-table/center-column";
import { inventoryListOptions } from "./inventory-query";
import { INVENTORY_TABLES, INVENTORY_PAGE_SIZE } from "./inventory-table";
import { useInventoryContext } from "./use-inventory-context";
import { useInventoryColumns } from "./use-inventory-columns";
import { inventoryRecordLink } from "./inventory-links";
import type { InventoryKind, InventoryRecord } from "./inventory-links";
import { InventoryCreateDialog } from "./InventoryCreateDialog";
import { InventoryQuickView, columnFacts, usePeekRows } from "./InventoryQuickView";
import type { InventoryPeekSource } from "./InventoryQuickView";
import { LocationsMap } from "./locations/LocationsMap";

function useInventoryTable(kind: InventoryKind) {
  const base = useTableUrlState(INVENTORY_TABLES[kind]);
  const navigate = useNavigate();
  return buildTableController(
    base.config,
    { state: base.state, ignored: base.ignored.filter((key) => key !== "custody_location") },
    (patch) => {
      void navigate({ to: ".", search: (previous) => applyPatch(previous, patch) });
    },
  );
}

/** The kind's columns; lots and locations also show their center. */
function useListColumns(kind: InventoryKind) {
  const base = useInventoryColumns(kind);
  const withCenter = useCenterColumns(base, (row) => ("center" in row ? row.center : null), {
    after: "name",
  });
  return kind === "supplies" ? base : withCenter;
}

function RecordStatus({ row }: { row: InventoryRecord }) {
  if ("status" in row) return <StatusBadge domain="lot" state={row.status} />;
  return <StatusBadge domain="location" state={row.is_active ? "active" : "inactive"} />;
}

const KIND_LABEL = {
  supplies: "discovery.typeOne.supply",
  lots: "discovery.typeOne.lot",
  locations: "discovery.typeOne.location",
} as const;

function usePeekSource(kind: InventoryKind): InventoryPeekSource<InventoryRecord> {
  const { t } = useTranslation();
  const columns = useListColumns(kind);
  return {
    kind: t(KIND_LABEL[kind]),
    codeOf: (row) => row.code,
    facts: (row) => columnFacts(columns, row, t),
    status: (row) => <RecordStatus row={row} />,
    record: (code) => inventoryRecordLink(kind, code),
  };
}

/** W8 supplies, W9 lots and W11 locations on the list template, with the row's quick view. */
export function InventoryList({ kind }: { kind: InventoryKind }) {
  const { t } = useTranslation();
  const controller = useInventoryTable(kind);
  const scope = useInventoryContext();
  const query = useQuery(inventoryListOptions(scope, kind, controller.state));
  const columns = useListColumns(kind);
  const source = usePeekSource(kind);
  const peekRows = usePeekRows(source.codeOf);
  const rows = query.data?.results ?? [];
  const locations = rows.every((row) => "geometry" in row) ? rows : [];
  const title = t(`inventory.page.${kind}`);
  return (
    <ListPage
      title={title}
      description={t(`inventory.page.${kind}Purpose`)}
      actions={scope.readContext.mode === "admission" && <InventoryCreateDialog kind={kind} />}
      quickView={<InventoryQuickView source={source} rows={rows} isLoading={query.isLoading} />}
    >
      {scope.readContext.mode === "custody" && (
        <InlineNotice tone="info">{t("inventory.context.readonly")}</InlineNotice>
      )}
      <FilterBar controller={controller} />
      <DataTable<InventoryRecord>
        caption={title}
        columns={columns}
        getRowId={(row) => row.id}
        controller={controller}
        data={pageTableData<InventoryRecord>(query, controller.state.page, INVENTORY_PAGE_SIZE)}
        {...peekRows}
      />
      {kind === "locations" && <LocationsMap locations={locations} />}
    </ListPage>
  );
}
