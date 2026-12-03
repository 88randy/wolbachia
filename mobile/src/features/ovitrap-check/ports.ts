import { parseQr } from "./domain.ts";
import type { FieldEventEnvelope } from "../../outbox/outbox-event.ts";
import { BAG_CODE, normalizeBagCode } from "./label-pool.ts";
import type { PoolLabel } from "./label-pool.ts";
import type { Draft } from "./types.ts";
/** No catalog and rules on the phone and none could be downloaded: no draft is created. */
export class CatalogUnavailableError extends Error {
  constructor(cause?: unknown) {
    super("The capture catalog is not on this phone and could not be downloaded.", { cause });
    this.name = "CatalogUnavailableError";
  }
}
export class PendingDraftError extends Error {
  constructor() {
    super("A different capture draft is pending.");
    this.name = "PendingDraftError";
  }
}
/** Reject a target switch without destroying or disguising the pending draft. */
export function assertSameTarget(current: Draft, mode: Draft["mode"], id?: string): void {
  if (current.mode !== mode || (mode === "check" && current.ovitrapId !== id))
    throw new PendingDraftError();
}
/** Invalid coordinates never look compliant; missing/poor accuracy remains explicit for server review. */
export function normalizeGps(gps: FieldEventEnvelope["gps"]): FieldEventEnvelope["gps"] {
  if (!gps) return null;
  if (
    !Number.isFinite(gps.lat) ||
    !Number.isFinite(gps.lng) ||
    Math.abs(gps.lat) > 90 ||
    Math.abs(gps.lng) > 180
  )
    return null;
  const accuracy = gps.accuracy_m;
  return {
    lat: gps.lat,
    lng: gps.lng,
    accuracy_m: typeof accuracy === "number" && Number.isFinite(accuracy) ? accuracy : null,
  };
}

type BagIdentity = Pick<Draft, "bagCode" | "bagUuid" | "bagQrHistory" | "bagLabelId">;

/** `label` is the pool label the scanner resolved for this scan or typed code, if the phone knows it. */
export function bagIdentity(
  value: string,
  draft: Draft,
  label: PoolLabel | null = null,
): BagIdentity {
  const parsed = parseQr(value.trim(), "bag");
  return parsed ? scannedBag(parsed.id, draft, label) : typedBag(value, draft, label);
}

function scannedBag(id: string, draft: Draft, label: PoolLabel | null): BagIdentity {
  const assigned = draft.assignment?.bags.find((bag) => bag.id === id)?.code;
  return {
    bagCode: label?.code ?? assigned ?? "",
    bagUuid: id,
    bagLabelId: label?.id ?? null,
    bagQrHistory: [...new Set([...draft.bagQrHistory, id])],
  };
}

function typedBag(value: string, draft: Draft, label: PoolLabel | null): BagIdentity {
  const code = normalizeBagCode(value);
  if (!BAG_CODE.test(code)) throw new Error("Invalid manual bag code.");
  return {
    bagCode: code,
    bagUuid: null,
    bagLabelId: label?.id ?? null,
    bagQrHistory: draft.bagQrHistory,
  };
}

/** Saving was refused for a known reason; the screen shows that reason, never a generic text. */
export class CaptureBlockedError extends Error {
  readonly gate: string;
  constructor(gate: string) {
    super("Capture blocked: " + gate);
    this.name = "CaptureBlockedError";
    this.gate = gate;
  }
}

export class CatalogChangedError extends Error {
  constructor() {
    super("Captured choice is absent from the new snapshot.");
    this.name = "CatalogChangedError";
  }
}
