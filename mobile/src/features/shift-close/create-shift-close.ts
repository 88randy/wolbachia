import { captureLocalDate } from "../day/capture-local-date.ts";
import { randomUUID } from "expo-crypto";
import { ownerKey } from "../../attachments/types.ts";
import { acceptedEvidenceOwner } from "../../attachments/accepted-owner.ts";
import { ShiftCloseService } from "./service.ts";
import { readClosingSupplies } from "./supplies.ts";
import { closePendingPoints } from "./pending-points.ts";
import { DEFAULT_TIME_ZONE } from "../../sync/format-time.ts";
import type { SqlExecutor } from "../../db/sql.ts";
import type { DayService } from "../day/service.ts";
import type { DayBundleService } from "../day/bundle-service.ts";
import type { AuthController } from "../../auth/auth-controller.ts";
import type { CredentialStore } from "../../auth/credential-store.ts";
import type { Attachments } from "../../attachments/create-attachments.ts";
import type { EvidencePort } from "../ovitrap-check/types.ts";
import type { SyncEngine } from "../../sync/sync-engine.ts";
import type { ShiftOpenService } from "../shift-open/service.ts";
import type { TrackRecorder } from "../track/track-recorder.ts";
interface Dependencies {
  readonly db: SqlExecutor;
  readonly day: DayService;
  readonly bundle: DayBundleService;
  readonly auth: AuthController;
  readonly tokens: CredentialStore;
  readonly deviceId: string;
  readonly attachments: Attachments;
  readonly evidence: EvidencePort;
  readonly engine: SyncEngine;
  readonly shiftOpen: ShiftOpenService;
  readonly track: Pick<TrackRecorder, "reconcile">;
}
function currentIdentity(deps: Dependencies) {
  return acceptedEvidenceOwner({
    profile: deps.auth.getSnapshot().profile,
    credentials: deps.tokens.getSnapshot(),
    deviceId: deps.deviceId,
  });
}
function currentOwner(deps: Dependencies): string | null {
  const identity = currentIdentity(deps);
  return identity === null ? null : ownerKey(identity.owner);
}
function supplyReader(deps: Dependencies, readRevision: () => number) {
  return () => {
    const identity = currentIdentity(deps);
    const revision = readRevision();
    return readClosingSupplies(deps.db, {
      identity,
      isCurrent: () => {
        const current = currentIdentity(deps);
        return (
          revision === readRevision() &&
          deps.auth.getSnapshot().phase === "unlocked" &&
          identity !== null &&
          current !== null &&
          identity.sessionId === current.sessionId &&
          ownerKey(identity.owner) === ownerKey(current.owner)
        );
      },
    });
  };
}
async function pendingPoints(day: DayService, auth: AuthController) {
  const organization = auth.getSnapshot().profile?.organization;
  return closePendingPoints(await day.read(), {
    now: new Date(),
    timeZone: organization?.timezone ?? DEFAULT_TIME_ZONE,
    epiWeek: organization?.epi_week ?? null,
  });
}
function notifyLocalClose(deps: Dependencies): void {
  deps.day.stopLocation();
  // Cuts the last segment and stops the background service; local, so it works offline.
  void deps.track.reconcile();
  deps.shiftOpen.notifyLocalClose();
  void deps.engine.hint();
}
/** Close uses the existing short projection writer and actual session owner; no capture awaits network. */
export function createShiftClose(deps: Dependencies): ShiftCloseService {
  let revision = 0;
  deps.auth.subscribe(() => {
    revision += 1;
  });
  return new ShiftCloseService({
    db: deps.db,
    now: () => new Date(),
    uuid: randomUUID,
    identity: () => currentOwner(deps),
    admission: () =>
      deps.auth.getSnapshot().phase === "unlocked" &&
      deps.auth.getSnapshot().profile?.permissions.includes("field_event.sync")
        ? String(revision)
        : null,
    canReconcile: () =>
      deps.auth.getSnapshot().profile?.permissions.includes("supply_assignment.reconcile") ?? false,
    supplySource: supplyReader(deps, () => revision),
    localDate: (instant) =>
      captureLocalDate(instant, deps.auth.getSnapshot().profile?.organization?.timezone),
    serialize: (write) => deps.bundle.captureProjectionWriter()(write),
    pending: () => pendingPoints(deps.day, deps.auth),
    attachments: deps.attachments,
    photos: deps.evidence,
    notify: () => {
      notifyLocalClose(deps);
    },
  });
}
