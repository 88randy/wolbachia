import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { unwrap } from "@wolbachia/api-client";
import type { MessageKey } from "@wolbachia/i18n";
import { reportSessionError } from "../../../session/session-events";
import { scannedCode } from "../../../scan/scanned-code";
import { useInventoryContext } from "../../use-inventory-context";
import { inventoryFailure } from "../../inventory-failure";
import { matchScan } from "./scan-match";
import type { ScanMatch } from "./scan-match";
import { createScanQueue } from "./scan-queue";
import type { ScanQueue } from "./scan-queue";
import type { StockChoice } from "./transfer-draft";
import type { NewTransfer } from "./use-new-transfer";

export type ScanNotice =
  | { kind: "idle" }
  | { kind: "added" | "duplicate" | "blocked"; choice: StockChoice }
  | { kind: "unknown"; code: string }
  | { kind: "ambiguous"; code: string }
  | { kind: "failed"; key: MessageKey };
export interface Ambiguity {
  code: string;
  choices: StockChoice[];
}
/** A label is never longer than this; anything longer is not one of ours. */
const MAX_CODE = 100;
const SCAN_PAGE_SIZE = 100;

function useScanRuntime(form: NewTransfer) {
  const cache = useQueryClient();
  const scope = useInventoryContext();
  const latest = useRef({ form, scope });
  latest.current = { form, scope };
  const [notice, setNotice] = useState<ScanNotice>({ kind: "idle" });
  const [ambiguities, setAmbiguities] = useState<Ambiguity[]>([]);
  const [waiting, setWaiting] = useState(0);
  return { cache, latest, notice, setNotice, ambiguities, setAmbiguities, waiting, setWaiting };
}
type Runtime = ReturnType<typeof useScanRuntime>;

/** A choice with a blocker still goes in the list, with its reason (as in the design). */
function place(runtime: Runtime, choice: StockChoice) {
  const added = runtime.latest.current.form.addChoice(choice);
  const kind = added ? (choice.blocked_by.length > 0 ? "blocked" : "added") : "duplicate";
  runtime.setNotice({ kind, choice });
}
function offerChoices(runtime: Runtime, code: string, choices: StockChoice[]) {
  runtime.setAmbiguities((all) => [...all.filter((item) => item.code !== code), { code, choices }]);
  runtime.setNotice({ kind: "ambiguous", code });
}
function accept(runtime: Runtime, code: string, match: ScanMatch) {
  if (match.status === "one") place(runtime, match.choice);
  else if (match.status === "ambiguous") offerChoices(runtime, code, match.choices);
  else runtime.setNotice({ kind: "unknown", code });
}
const routeOf = (form: NewTransfer) =>
  JSON.stringify([form.draft.originId, form.draft.destinationId]);
async function resolve(runtime: Runtime, code: string, signal: AbortSignal) {
  const { scope, form } = runtime.latest.current;
  const route = routeOf(form);
  try {
    const query = {
      action: "create" as const,
      origin: form.draft.originId,
      destination: form.draft.destinationId,
      search: code,
      page_size: SCAN_PAGE_SIZE,
    };
    const page = unwrap(
      await scope.client.GET("/api/v1/transfers/preparation-stock/", { params: { query }, signal }),
    );
    const now = runtime.latest.current;
    if (signal.aborted || !now.scope.isCurrentRead() || routeOf(now.form) !== route) return;
    accept(runtime, code, matchScan(code, page.results));
  } catch (error) {
    if (signal.aborted) return;
    runtime.setNotice({ kind: "failed", key: inventoryFailure(error).key });
    reportSessionError(error, runtime.cache);
  }
}

function scanActions(runtime: Runtime, queue: ScanQueue, setText: (text: string) => void) {
  const drop = (code: string) => {
    runtime.setAmbiguities((all) => all.filter((item) => item.code !== code));
  };
  return {
    /** Captures and clears the input synchronously, so the next scan starts on an empty field. */
    scan: (raw: string) => {
      const code = scannedCode(raw);
      setText("");
      if (code === "") return;
      if (code.length <= MAX_CODE) queue.push(code);
      else runtime.setNotice({ kind: "unknown", code: code.slice(0, MAX_CODE) });
    },
    pick: (choice: StockChoice) => {
      place(runtime, choice);
    },
    choose: (code: string, choice: StockChoice) => {
      drop(code);
      place(runtime, choice);
    },
    dismiss: drop,
  };
}

/**
 * Scan-first preparation: every code read becomes one server lookup, in reading order, and the
 * input is free again immediately. Mounted per route (keyed), so leaving or changing the route
 * drops the queue and any pending choice.
 */
export function useTransferScan(form: NewTransfer) {
  const runtime = useScanRuntime(form);
  const [text, setText] = useState("");
  const [queue] = useState(() =>
    createScanQueue((code, signal) => resolve(runtime, code, signal), runtime.setWaiting),
  );
  useEffect(
    () => () => {
      queue.clear();
    },
    [queue],
  );
  const { notice, ambiguities, waiting } = runtime;
  return { text, setText, notice, ambiguities, waiting, ...scanActions(runtime, queue, setText) };
}
export type TransferScan = ReturnType<typeof useTransferScan>;
