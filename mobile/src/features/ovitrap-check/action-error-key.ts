import { StaleCaptureError, ConcurrentCaptureError } from "./capture-identity.ts";
import type { MessageKey } from "@wolbachia/i18n";
import { writeErrorKey } from "../../outbox/write-error-key.ts";
import {
  CaptureBlockedError,
  CatalogChangedError,
  CatalogUnavailableError,
  PendingDraftError,
} from "./ports.ts";
import { ImmutableCaptureError } from "./draft-buffer.ts";
import { ShiftBlockedError } from "./shift-authorization.ts";
import { CameraError } from "../../attachments/photo-acquisition.ts";
import { EvidenceError } from "../../attachments/types.ts";
const CAMERA_KEYS = {
  camera_permission_denied: "mobile.camera.permissionDenied",
  camera_permission_blocked: "mobile.camera.permissionBlocked",
  camera_unavailable: "mobile.ovitrap.photoUnavailable",
  camera_result_invalid: "mobile.camera.resultInvalid",
  camera_busy: "mobile.camera.busy",
  camera_unlock_required: "mobile.camera.unlockRequired",
} as const;
const EVIDENCE_KEYS: Readonly<Partial<Record<string, MessageKey>>> = {
  stale_context: "mobile.ovitrap.staleView",
  owner_unproven: "mobile.camera.ownerRequired",
  owner_conflict: "mobile.camera.ownerRequired",
  file_type: "mobile.camera.fileType",
  file_size: "mobile.camera.fileSize",
};
function acquisitionErrorKey(error: unknown): MessageKey | null {
  if (error instanceof ConcurrentCaptureError) return "mobile.ovitrap.concurrentEdit";
  if (error instanceof CameraError) return CAMERA_KEYS[error.code];
  if (error instanceof EvidenceError)
    return EVIDENCE_KEYS[error.code] ?? "mobile.camera.fileFailed";
  return null;
}
const BLOCKED_KEYS: Readonly<Record<string, MessageKey>> = {
  shift: "mobile.ovitrap.shiftBlocked",
  review: "mobile.ovitrap.blockedReview",
  evidence: "mobile.ovitrap.blockedPhoto",
  prepare: "mobile.ovitrap.blockedPrepare",
  retired: "mobile.ovitrap.blockedRetired",
  bagReserved: "mobile.ovitrap.blockedBagReserved",
};
const OUTDATED_GATES = ["scope", "assignment", "point", "catalog", "rules", "weekContext"];
function blockedKey(gate: string): MessageKey {
  if (OUTDATED_GATES.includes(gate)) return "mobile.ovitrap.blockedOutdated";
  return BLOCKED_KEYS[gate] ?? "mobile.ovitrap.blockedStep";
}
export function actionErrorKey(error: unknown): MessageKey {
  const acquisition = acquisitionErrorKey(error);
  if (acquisition) return acquisition;
  if (error instanceof CaptureBlockedError) return blockedKey(error.gate);
  if (error instanceof StaleCaptureError) return "mobile.ovitrap.staleView";
  if (error instanceof ShiftBlockedError) return "mobile.ovitrap.shiftBlocked";
  if (error instanceof ImmutableCaptureError) return "mobile.ovitrap.immutableEdit";
  if (error instanceof PendingDraftError) return "mobile.ovitrap.pendingDraft";
  if (error instanceof CatalogUnavailableError) return "mobile.ovitrap.catalogUnavailable";
  if (error instanceof CatalogChangedError) return "mobile.ovitrap.catalogChanged";
  return writeErrorKey(error);
}
