import { useQueryClient } from "@tanstack/react-query";
import type { Schemas } from "@wolbachia/api-client";
import { useRef, useState } from "react";
import { useApiClient } from "../../api/ApiClientProvider";
import { invalidateInventory } from "../inventory-query";
import { scanFailure } from "./scan-failure";
import type { ScanFailure } from "./scan-failure";
import { unwrapScan, useGuardedCall } from "./use-guarded-call";
import type { CallOutcome } from "./use-guarded-call";

export type CountResult = Schemas["CountResponse"];

/** The same location and scan list make the same request, so a retry reuses its `client_uuid`. */
const signatureOf = (location: string, codes: readonly string[]) =>
  JSON.stringify([location, codes]);

function useCountState() {
  const [location, setLocation] = useState<string | undefined>();
  const [codes, setCodes] = useState<string[]>([]);
  const [preview, setPreview] = useState<{ signature: string; result: CountResult } | undefined>();
  const [closed, setClosed] = useState<CountResult | undefined>();
  const [failure, setFailure] = useState<ScanFailure | undefined>();
  const [isBusy, setBusy] = useState(false);
  const signature = location === undefined ? "" : signatureOf(location, codes);
  return {
    ...{ location, setLocation, codes, setCodes, closed, setClosed },
    ...{ failure, setFailure, isBusy, setBusy, setPreview, signature },
    preview: preview?.signature === signature ? preview.result : undefined,
  };
}
type State = ReturnType<typeof useCountState>;

type Mode = "preview" | "close";
type Outcome = CallOutcome<{ data: CountResult; status: number }>;

/** Puts a finished request on screen: the preview, the closed count, or why it failed. */
function settle(state: State, request: { mode: Mode; signature: string }, outcome: Outcome) {
  state.setBusy(false);
  if (!outcome.ok) {
    const failure = scanFailure(outcome.error);
    state.setFailure(failure);
    if (failure.isLocation) state.setLocation(undefined);
    return;
  }
  const result = outcome.value.data;
  if (request.mode === "close") state.setClosed(result);
  else state.setPreview({ signature: request.signature, result });
}

/**
 * One POST of the count (a preview or the close). Closing reuses its `client_uuid` while the
 * location and scan list are the same, so a retry after a 429 or a lost answer is idempotent.
 */
function useCountRequest(state: State) {
  const client = useApiClient();
  const call = useGuardedCall();
  const cache = useQueryClient();
  const closeUuid = useRef<{ signature: string; id: string } | undefined>(undefined);
  return async (mode: Mode) => {
    const { location, codes, signature } = state;
    if (location === undefined || state.isBusy) return;
    if (closeUuid.current?.signature !== signature)
      closeUuid.current = { signature, id: crypto.randomUUID() };
    const id = mode === "close" ? closeUuid.current.id : crypto.randomUUID();
    const body = { client_uuid: id, location_code: location, scanned_codes: codes };
    state.setBusy(true);
    state.setFailure(undefined);
    const outcome = await call(async (signal) =>
      unwrapScan(
        await client.POST("/api/v1/inventory/location-counts/", {
          body: { ...body, preview: mode === "preview" },
          signal,
        }),
      ),
    );
    if (outcome === undefined) return;
    settle(state, { mode, signature }, outcome);
    if (mode === "close" && outcome.ok) void invalidateInventory(cache);
  };
}

/** What the screen can do to the count: scan, remove, change the location or start over. */
function useCountActions(state: State) {
  return {
    setLocation: (code: string) => {
      state.setFailure(undefined);
      state.setLocation(code);
    },
    changeLocation: () => {
      state.setLocation(undefined);
      state.setCodes([]);
    },
    scanUnit: (code: string) => {
      state.setCodes((all) => (all.includes(code) ? all : [...all, code]));
    },
    removeUnit: (code: string) => {
      state.setCodes((all) => all.filter((entry) => entry !== code));
    },
    restart: () => {
      state.setLocation(undefined);
      state.setCodes([]);
      state.setPreview(undefined);
      state.setClosed(undefined);
      state.setFailure(undefined);
    },
  };
}

/**
 * Count by location: scan the location, scan every unit found, compare (a preview that records
 * nothing), then close (which records the count and one difference per gap). Changing the scan
 * list makes the preview stale: closing needs a fresh comparison of exactly what is on screen.
 */
export function useLocationCount() {
  const state = useCountState();
  const run = useCountRequest(state);
  return {
    ...{ location: state.location, codes: state.codes, failure: state.failure },
    ...{ isBusy: state.isBusy, closed: state.closed, preview: state.preview },
    ...useCountActions(state),
    compare: () => run("preview"),
    close: () => run("close"),
  };
}
export type LocationCount = ReturnType<typeof useLocationCount>;
