import type { Route } from "../../navigation/routes.ts";
import type { DraftKind, KeepReason, UnfinishedDraft } from "./types.ts";

type Loose = Readonly<Record<string, unknown>>;

const asRecord = (value: unknown): Loose =>
  typeof value === "object" && value !== null ? (value as Loose) : {};
const text = (value: unknown): string | null =>
  typeof value === "string" && value.trim() !== "" ? value : null;

const LIFECYCLE_ROUTE: Readonly<
  Record<string, "ovitrapReplace" | "ovitrapRelocate" | "ovitrapRemove">
> = {
  replace: "ovitrapReplace",
  relocate: "ovitrapRelocate",
  remove: "ovitrapRemove",
};
const SOURCE_KINDS: readonly string[] = ["reading", "lot", "release"];

function lifecycleRoute(draft: Loose): Route {
  return {
    name: LIFECYCLE_ROUTE[String(draft.kind)] ?? "ovitrapReplace",
    ovitrapId: text(draft.ovitrapId) ?? "",
    manualCapture: draft.manualCapture === true,
  };
}

function releaseRoute(draft: Loose): Route {
  const pins = asRecord(draft.pins);
  return {
    name: "releaseCapture",
    taskId: text(asRecord(pins.task).id),
    deviceId: text(asRecord(pins.device).id),
    manualCapture: draft.manualCapture === true,
  };
}

function sampleRoute(draft: Loose): Route {
  const source = asRecord(draft.sourceRef);
  const hasSource = typeof source.id === "string" && SOURCE_KINDS.includes(String(source.kind));
  return {
    name: "sampleCapture",
    sampleId: text(draft.sampleId),
    sourceRef: hasSource
      ? { kind: source.kind as "reading" | "lot" | "release", id: source.id as string }
      : null,
    manualCapture: draft.manualCapture === true,
  };
}

/** The existing screen that resumes the draft: each flow reads its own stored draft on open. */
const RESUME: Readonly<Record<DraftKind, (draft: Loose) => Route>> = {
  shiftOpen: () => ({ name: "openShift" }),
  ovitrap: () => ({ name: "ovitrapCapture" }),
  lifecycle: lifecycleRoute,
  supplyReceipt: () => ({ name: "supplyReceipt" }),
  fuel: () => ({ name: "fuel" }),
  incident: () => ({ name: "incidents" }),
  release: releaseRoute,
  sample: sampleRoute,
};

const pointCode = (draft: Loose): string | null => text(asRecord(draft.point).code);

/** The human code or place of the draft, when it has one. */
const LABEL: Readonly<Record<DraftKind, (draft: Loose) => string | null>> = {
  shiftOpen: (draft) => text(draft.motorcycle_code),
  ovitrap: pointCode,
  lifecycle: pointCode,
  supplyReceipt: () => null,
  fuel: (draft) => text(draft.motorcycleCode),
  incident: () => null,
  release: (draft) => text(asRecord(asRecord(draft.pins).task).release_point_code),
  sample: (draft) => text(draft.code),
};

function keepReasonOf(kind: DraftKind, isLocked: boolean): KeepReason | null {
  if (kind === "shiftOpen") return "shift";
  return isLocked ? "chain" : null;
}

/** One stored draft turned into a list row. Unreadable JSON still lists (so it can be resolved). */
export function describeDraft(kind: DraftKind, raw: string, isLocked: boolean): UnfinishedDraft {
  let draft: Loose = {};
  try {
    draft = asRecord(JSON.parse(raw));
  } catch {
    // shortcut: an unreadable draft lists with no code or time, when it shows up in the field read it properly.
  }
  const started = text(draft.deviceTime);
  return {
    kind,
    id: text(draft.eventId) ?? text(draft.openingEventId) ?? "",
    startedAt: started !== null && Number.isFinite(Date.parse(started)) ? started : null,
    label: LABEL[kind](draft),
    resume: RESUME[kind](draft),
    keepReason: keepReasonOf(kind, isLocked),
    // Older sample drafts do not say where the ID came from: warn, the safe side.
    hasLabelWarning: kind === "sample" && draft.isIdScanned !== false,
  };
}
