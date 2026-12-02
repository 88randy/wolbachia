import { useQuery } from "@tanstack/react-query";
import { useContext, useEffect } from "react";
import { ApiError } from "@wolbachia/api-client";
import { useCan } from "../session/use-can";
import { inventoryRecordOptions } from "./inventory-query";
import { useInventoryContext, useInventoryCode } from "./use-inventory-context";
import type { InventoryKind, InventoryRecord } from "./inventory-links";
import { InventoryDraftMemory } from "./use-inventory-draft";

const updatePermission = {
  supplies: "supply_type.update",
  lots: "lot.update",
  locations: "location.update",
} as const;

function useDraftRetirement(options: { kind: InventoryKind; code: string; denied: boolean }) {
  const memory = useContext(InventoryDraftMemory);
  const { kind, code, denied } = options;
  useEffect(() => {
    if (denied)
      memory.current = Object.fromEntries(
        Object.entries(memory.current).filter(
          ([key, draft]) => !key.startsWith(kind + ":") || draft.reviewed?.code !== code,
        ),
      );
  }, [denied, code, kind, memory]);
}

function visibleRecord(
  record: InventoryRecord | null | undefined,
  target: { code: string; location?: string },
) {
  if (!record || record.code !== target.code) return null;
  if (
    target.location &&
    (!("safety_location_id" in record) || record.safety_location_id !== target.location)
  )
    return null;
  return record;
}

function deniedRecord({
  query,
  record,
  editable,
}: {
  query: { error: unknown; isSuccess: boolean; isFetching: boolean; isPlaceholderData: boolean };
  record: InventoryRecord | null;
  editable: boolean;
}) {
  if (query.error instanceof ApiError && [403, 404].includes(query.error.status)) return true;
  return query.isSuccess && !query.isFetching && !query.isPlaceholderData && (!record || !editable);
}

/** The record in the URL, in its read context; a denied or vanished one drops its private draft. */
export function useInventoryRecord(kind: InventoryKind) {
  const code = useInventoryCode() ?? "";
  const scope = useInventoryContext();
  const query = useQuery(inventoryRecordOptions(scope, kind, code));
  const custody = kind === "lots" && scope.readContext.mode === "custody";
  const readonly = scope.readContext.mode !== "admission";
  const editable = useCan()(updatePermission[kind]) && !readonly;
  const location = scope.readContext.mode === "custody" ? scope.readContext.location : undefined;
  const record = visibleRecord(query.data, { code, ...(custody && location ? { location } : {}) });
  useDraftRetirement({
    kind,
    code,
    denied: !readonly && deniedRecord({ query, record, editable }),
  });
  return { query, record, editable, custody, readonly };
}
export type InventoryRecordModel = ReturnType<typeof useInventoryRecord>;
