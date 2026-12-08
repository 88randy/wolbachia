import { useQuery } from "@tanstack/react-query";
import { unwrap } from "@wolbachia/api-client";
import type { Schemas } from "@wolbachia/api-client";
import { useCan } from "../../session/use-can";
import { inventoryScopedOptions } from "../inventory-read-context";
import { PENDING_LABELS } from "../inventory-table";
import { useInventoryContext } from "../use-inventory-context";
import { useTotal } from "./use-inventory-hub";
import type { Scope } from "./use-inventory-hub";

/** Rows shown per inbox kind: the inbox lists the oldest few and links to the full list. */
export const INBOX_ROWS = 4;
const WEEK_MS = 7 * 86_400_000;

interface OldestRequest<T> {
  key: string;
  enabled: boolean;
  read: (client: Scope["client"]) => Promise<{ count: number; results: T[] }>;
}

function useOldestRows<T>(scope: Scope, { key, enabled, read }: OldestRequest<T>) {
  const options = inventoryScopedOptions(scope, {
    key: ["inventory", "home", key],
    queryFn: () => read(scope.client),
  });
  return useQuery({ ...options, enabled: options.enabled && enabled });
}

function useTransfers(scope: Scope, state: "prepared" | "dispatched", enabled: boolean) {
  return useOldestRows<Schemas["Transfer"]>(scope, {
    key: `transfers-${state}`,
    enabled,
    read: (client) =>
      client
        .GET("/api/v1/transfers/", {
          params: { query: { state, ordering: "created_at", page_size: INBOX_ROWS } },
        })
        .then(unwrap),
  });
}

function lotTotal(query: {
  status?: "draft" | "available";
  blocked_by?: "condition_breach";
  label_state?: string;
}) {
  return (client: Scope["client"]) =>
    client.GET("/api/v1/lots/", { params: { query: { ...query, page_size: 1 } } }).then(unwrap);
}

function useLotTotals(scope: Scope, enabled: boolean) {
  return {
    available: useTotal(
      scope,
      { key: "lots-available", enabled },
      lotTotal({ status: "available" }),
    ),
    drafts: useTotal(scope, { key: "lots-draft", enabled }, lotTotal({ status: "draft" })),
    conditionHolds: useTotal(
      scope,
      { key: "lots-condition", enabled },
      lotTotal({ blocked_by: "condition_breach" }),
    ),
  };
}

function courierTotal(status: "released" | "planned") {
  return (client: Scope["client"]) =>
    client
      .GET("/api/v1/courier-assignments/", { params: { query: { status, page_size: 1 } } })
      .then(unwrap);
}

function useOutboundTotals(scope: Scope, can: (permission: string) => boolean) {
  const couriers = can("inventory.allocate");
  const weekAgo = new Date(Date.now() - WEEK_MS).toISOString();
  return {
    released: useTotal(
      scope,
      { key: "couriers-released", enabled: couriers },
      courierTotal("released"),
    ),
    planned: useTotal(
      scope,
      { key: "couriers-planned", enabled: couriers },
      courierTotal("planned"),
    ),
    writeOffs: useTotal(
      scope,
      { key: "write-offs-week", enabled: can("inventory.write_off") },
      (client) =>
        client
          .GET("/api/v1/write-offs/", {
            params: { query: { created_at_from: weekAgo, page_size: 1 } },
          })
          .then(unwrap),
    ),
  };
}

function useDiscrepancies(scope: Scope, enabled: boolean) {
  return useOldestRows<Schemas["Discrepancy"]>(scope, {
    key: "discrepancies",
    enabled,
    read: (client) =>
      client
        .GET("/api/v1/discrepancies/", {
          params: { query: { status: "open", ordering: "created_at", page_size: INBOX_ROWS } },
        })
        .then(unwrap),
  });
}

/** Lots that still need a label (none printed, or printed and not confirmed), oldest first. */
function useUnlabeledLots(scope: Scope, enabled: boolean) {
  return useOldestRows<Schemas["Lot"]>(scope, {
    key: "labels-pending",
    enabled,
    read: (client) =>
      client
        .GET("/api/v1/lots/", {
          params: {
            query: { label_state: PENDING_LABELS, ordering: "created_at", page_size: INBOX_ROWS },
          },
        })
        .then(unwrap),
  });
}

/** Courier returns the warehouse still has to accept (issue 445), oldest first. */
function useReturns(scope: Scope, enabled: boolean) {
  return useOldestRows<Schemas["SupplyReconciliationRead"]>(scope, {
    key: "returns",
    enabled,
    read: (client) =>
      client
        .GET("/api/v1/reconciliations/", {
          params: {
            query: { pending_returns: true, ordering: "created_at", page_size: INBOX_ROWS },
          },
        })
        .then(unwrap),
  });
}

/** Read models of the inventory home: stage totals and the oldest pending rows, all scoped. */
export function useInventoryHome() {
  const scope = useInventoryContext();
  const can = useCan();
  const transfers = can("transfer.read");
  const canLabel = can("lot.label") && can("lot.read");
  return {
    ...useLotTotals(scope, can("lot.read")),
    ...useOutboundTotals(scope, can),
    toReceive: useTransfers(scope, "dispatched", transfers),
    toDispatch: useTransfers(scope, "prepared", transfers),
    discrepancies: useDiscrepancies(scope, can("discrepancy.read")),
    returns: useReturns(scope, can("inventory.reconcile")),
    toLabel: useUnlabeledLots(scope, canLabel),
    unlabeled: useTotal(
      scope,
      { key: "lots-unlabeled", enabled: canLabel },
      lotTotal({ label_state: "unlabeled" }),
    ),
  };
}
export type InventoryHomeData = ReturnType<typeof useInventoryHome>;
