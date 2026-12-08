import { useQueryClient } from "@tanstack/react-query";
import type { Schemas } from "@wolbachia/api-client";
import { useRef, useState } from "react";
import { useApiClient } from "../../api/ApiClientProvider";
import { invalidateInventory } from "../inventory-query";
import { scanFailure } from "./scan-failure";
import type { ScanFailure } from "./scan-failure";
import { unwrapScan, useGuardedCall } from "./use-guarded-call";

export type PutawayResult = Schemas["PutawayResult"];

/** One scanned unit. Its id is the `client_uuid` of its request, so a retry is idempotent. */
export interface PutawayRow {
  id: string;
  code: string;
  location: string;
  state: "sending" | "done" | "failed";
  result?: PutawayResult;
  failure?: ScanFailure;
}

/** The location the screen works on; a location the server does not know is scanned again. */
function useLocation() {
  const [location, setLocation] = useState<string | undefined>();
  const [error, setError] = useState<ScanFailure | undefined>();
  return {
    location,
    error,
    set: (code: string) => {
      setError(undefined);
      setLocation(code);
    },
    clear: () => {
      setLocation(undefined);
    },
    reject: (failure: ScanFailure) => {
      setLocation(undefined);
      setError(failure);
    },
  };
}

/** One unit per request, keyed by the row id so a retry repeats the same `client_uuid`. */
const bodyOf = (row: PutawayRow) => ({
  client_uuid: row.id,
  location_code: row.location,
  unit_codes: [row.code],
});

/** The POST of one unit, guarded against a session that changed while it was in flight. */
function useSendPutaway() {
  const client = useApiClient();
  const call = useGuardedCall();
  return (row: PutawayRow) =>
    call(async (signal) =>
      unwrapScan(await client.POST("/api/v1/inventory/putaway/", { body: bodyOf(row), signal })),
    );
}

/** Sends one unit at a time, in reading order: a slow answer never blocks the next scan. */
function useRowQueue(onUnknownLocation: (failure: ScanFailure) => void) {
  const request = useSendPutaway();
  const cache = useQueryClient();
  const [rows, setRows] = useState<PutawayRow[]>([]);
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const patch = (id: string, change: Partial<PutawayRow>) => {
    setRows((all) => all.map((row) => (row.id === id ? { ...row, ...change } : row)));
  };
  const send = async (row: PutawayRow) => {
    patch(row.id, { state: "sending" });
    const outcome = await request(row);
    if (outcome === undefined) return;
    if (outcome.ok) {
      patch(row.id, { state: "done", result: outcome.value.data.results[0] });
      void invalidateInventory(cache);
      return;
    }
    const failure = scanFailure(outcome.error);
    if (failure.isLocation) {
      setRows((all) => all.filter((entry) => entry.id !== row.id));
      onUnknownLocation(failure);
    } else patch(row.id, { state: "failed", failure });
  };
  const enqueue = (row: PutawayRow) => {
    queue.current = queue.current.then(() => send(row));
  };
  return { rows, setRows, enqueue };
}

/**
 * Scan put-away: the location first, then each unit, one request per unit. Every unit gets its
 * own result; a failed one can be retried with the same `client_uuid`.
 */
export function usePutaway() {
  const place = useLocation();
  const queue = useRowQueue(place.reject);
  return {
    location: place.location,
    locationError: place.error,
    rows: queue.rows,
    setLocation: place.set,
    changeLocation: place.clear,
    scanUnit: (code: string) => {
      if (place.location === undefined) return;
      const row: PutawayRow = {
        id: crypto.randomUUID(),
        code,
        location: place.location,
        state: "sending",
      };
      queue.setRows((all) => [row, ...all]);
      queue.enqueue(row);
    },
    retry: (id: string) => {
      const row = queue.rows.find((entry) => entry.id === id);
      if (row) queue.enqueue(row);
    },
  };
}
export type Putaway = ReturnType<typeof usePutaway>;
