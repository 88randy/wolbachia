/* eslint-disable max-lines-per-function -- build phase (2026-12-01): split in the hardening pass. */
import { useState } from "react";
import type { SyntheticEvent } from "react";
import type { MessageKey } from "@wolbachia/i18n";
import { useApiClient } from "../../../api/ApiClientProvider";
import { usePermitSubmit } from "../../permits/use-permit-submit";
import { MAX_BULK, buildCodes } from "./bulk-codes";

const REASONS: Record<string, MessageKey> = {
  release_device_code_conflict: "releases.bulk.taken",
  release_source_lot_invalid: "releases.bulk.lotInvalid",
};

/** Failing codes of a 409, from `blocked_by[0].params`; the API never sends user-facing text. */
function takenCodes(error: unknown): string {
  const list = (error as { blocked_by?: { params?: { codes?: unknown } }[] } | undefined)
    ?.blocked_by;
  const codes = list?.[0]?.params?.codes;
  return typeof codes === "string" ? codes : "";
}

/**
 * Preview first, then one all-or-nothing POST. The submit hook refuses a second click while one
 * is in flight; a repeat after success would hit the unique codes and fail without side effects.
 */
export function useBulkDevices() {
  const client = useApiClient();
  const [lotId, setLotId] = useState("");
  const [quadrantId, setQuadrantId] = useState("");
  const [prefix, setPrefix] = useState("");
  const [start, setStart] = useState("1");
  const [quantity, setQuantity] = useState("");
  const [incomplete, setIncomplete] = useState(false);
  const [taken, setTaken] = useState("");
  const [created, setCreated] = useState<readonly { id: string; code: string }[]>([]);
  const submit = usePermitSubmit(
    () => undefined,
    (reason) => REASONS[reason] ?? "releases.bulk.failed",
  );
  const codes = buildCodes({ prefix, start: Number(start), quantity: Number(quantity) });
  const send = (event: SyntheticEvent) => {
    event.preventDefault();
    const missing = lotId === "" || quadrantId === "" || codes.length === 0;
    setIncomplete(missing);
    if (missing) return;
    submit.run(async (guard) => {
      const answer = await client.POST("/api/v1/release-devices/bulk/", {
        body: { source_lot: lotId, quadrant: quadrantId, codes },
        signal: guard.signal,
      });
      setTaken(takenCodes(answer.error));
      if (answer.data !== undefined) setCreated(answer.data.devices);
      return answer;
    });
  };
  return {
    lotId,
    quadrantId,
    prefix,
    start,
    quantity,
    codes,
    incomplete,
    taken,
    created,
    tooMany: Number(quantity) > MAX_BULK,
    failure: submit.failure,
    isBusy: submit.isBusy,
    setLot: (lot: string, quadrant: string) => {
      setLotId(lot);
      setQuadrantId(quadrant);
    },
    setPrefix,
    setStart,
    setQuantity,
    send,
  };
}
