import type { FieldEventEnvelope } from "../../outbox/outbox-event.ts";
import { checklistIssue } from "../shift-open/domain.ts";
import type { Check, ChecklistCatalog } from "../shift-open/domain.ts";

/** `breakdown` is the catalog code that also reports an incident (docs/sync.md, decision 185). */
export const BREAKDOWN_REASON = "breakdown";
const WHOLE_NUMBER = /^\d+$/;
/** The backend's NOTE_MAX_LENGTH for `shift.motorcycle_change.note` (backend/shifts/models.py). */
export const NOTE_MAX_LENGTH = 500;

export type ChangeStep = "reason" | "motorcycle" | "odometer" | "checklist" | "incident";
export const CHANGE_STEPS: readonly ChangeStep[] = [
  "reason",
  "motorcycle",
  "odometer",
  "checklist",
  "incident",
];

/** Raw input is kept as typed so an incomplete or decreased reading survives a restart. */
export interface ChangeDraft {
  readonly shiftId: string;
  readonly changeEventId: string;
  /** When the draft began: a breakdown report older than this is not this change's report. */
  readonly startedAt: string;
  readonly fromCode: string;
  readonly reasonCode: string;
  readonly note: string;
  readonly toCode: string;
  readonly fromOdometer: string;
  readonly toOdometer: string;
  readonly checks: readonly Check[];
  /** Breakdown only: the courier chose to send the incident report with the change. */
  readonly reportIncident: boolean;
  readonly step: ChangeStep;
}

/** Why the current step cannot continue; each one has a sentence in `packages/i18n`. */
export type ChangeIssue =
  | "unconfigured"
  | "reason"
  | "note"
  | "noteLong"
  | "motorcycle"
  | "sameMotorcycle"
  | "motorcycleBlocked"
  | "fromOdometer"
  | "fromOdometerLow"
  | "toOdometer"
  | "checklist"
  | "checklistNote"
  | "catalogChanged";

export interface ChangeInput {
  readonly draft: ChangeDraft;
  readonly catalog: ChecklistCatalog | null;
  /** The motorcycle in use now and the odometer its current use started with. */
  readonly current: string;
  readonly startKm: number;
}

export function isBreakdown(draft: Pick<ChangeDraft, "reasonCode">): boolean {
  return draft.reasonCode === BREAKDOWN_REASON;
}
function isWhole(value: string): boolean {
  return WHOLE_NUMBER.test(value) && Number.isSafeInteger(Number(value));
}
function reasonIssue({ draft, catalog }: ChangeInput): ChangeIssue | null {
  const reason = catalog?.changeReasons?.find((item) => item.code === draft.reasonCode);
  if (!catalog?.changeReasons?.length) return "unconfigured";
  if (!reason) return "reason";
  if (draft.note.trim().length > NOTE_MAX_LENGTH) return "noteLong";
  return reason.is_other && !draft.note.trim() ? "note" : null;
}
function motorcycleIssue({ draft, catalog, current }: ChangeInput): ChangeIssue | null {
  const option = catalog?.motorcycles?.find((item) => item.code === draft.toCode);
  if (!option) return "motorcycle";
  if (option.code === current) return "sameMotorcycle";
  return option.isBlocked ? "motorcycleBlocked" : null;
}
function odometerIssue({ draft, startKm }: ChangeInput): ChangeIssue | null {
  if (!isWhole(draft.fromOdometer)) return "fromOdometer";
  if (Number(draft.fromOdometer) < startKm) return "fromOdometerLow";
  return isWhole(draft.toOdometer) ? null : "toOdometer";
}
function checklistProblem({ draft, catalog }: ChangeInput): ChangeIssue | null {
  const found = checklistIssue(catalog, draft.checks);
  if (found === "note") return "checklistNote";
  if (found !== null) return found;
  const retired = draft.checks.some(
    (check) => check.result !== "ok" && !catalog?.items.some((item) => item.code === check.item),
  );
  return retired ? "catalogChanged" : null;
}
const CHECKS: Readonly<
  Record<Exclude<ChangeStep, "incident">, (input: ChangeInput) => ChangeIssue | null>
> = {
  reason: reasonIssue,
  motorcycle: motorcycleIssue,
  odometer: odometerIssue,
  checklist: checklistProblem,
};
/** The first thing that stops this step, or null. The incident step is judged by the incident form. */
export function stepIssue(step: ChangeStep, input: ChangeInput): ChangeIssue | null {
  return step === "incident" ? null : CHECKS[step](input);
}
/** Every step before the last must pass before anything is saved. */
export function saveIssue(input: ChangeInput): ChangeIssue | null {
  for (const step of CHANGE_STEPS) {
    const issue = stepIssue(step, input);
    if (issue !== null) return issue;
  }
  return null;
}
/** Steps shown for this reason: the incident step exists only for a breakdown. */
export function stepsFor(draft: Pick<ChangeDraft, "reasonCode">): readonly ChangeStep[] {
  return isBreakdown(draft) ? CHANGE_STEPS : CHANGE_STEPS.slice(0, -1);
}
/** Warning, not a block: the server reviews a replacement below its last recorded kilometers. */
export function isBelowLast(draft: ChangeDraft, last: number | null): boolean {
  return last !== null && isWhole(draft.toOdometer) && Number(draft.toOdometer) < last;
}

/** Payload of `shift.motorcycle_change` schema 1, exactly the backend serializer (docs/sync.md). */
function changePayload(
  draft: ChangeDraft,
  catalog: ChecklistCatalog,
): FieldEventEnvelope["payload"] {
  const items = new Set(catalog.items.map((item) => item.code));
  const note = draft.note.trim();
  return {
    from_motorcycle_code: draft.fromCode,
    from_odometer_km: Number(draft.fromOdometer),
    to_motorcycle_code: draft.toCode,
    to_odometer_km: Number(draft.toOdometer),
    reason_code: draft.reasonCode,
    ...(note ? { note } : {}),
    to_checks: draft.checks.filter((check) => items.has(check.item)),
  };
}
export function changeEvent(input: {
  readonly draft: ChangeDraft;
  readonly catalog: ChecklistCatalog;
  readonly rulesVersion: string;
  readonly deviceTime: string;
}): FieldEventEnvelope {
  const { draft, catalog } = input;
  return {
    id: draft.changeEventId,
    type: "shift.motorcycle_change",
    schema_version: 1,
    device_time: input.deviceTime,
    shift_id: draft.shiftId,
    gps: null,
    manual_capture: true,
    voids_event_id: null,
    rules_version: input.rulesVersion,
    catalog_version: catalog.version,
    payload: changePayload(draft, catalog),
  };
}
