import type { FieldEventEnvelope } from "../../outbox/outbox-event.ts";
import type { ActivityType, ActivityZone, CommunityDraft, CommunityOptions } from "./types.ts";

export const MAX_COMMUNITY_TEXT = 1000;

export type CommunityErrorCode =
  | "type_required"
  | "zone_required"
  | "attendance_invalid"
  | "other_required"
  | "text_long"
  | "incident_unavailable"
  | "options_unavailable"
  | "scope";

export class CommunityError extends Error {
  readonly code: CommunityErrorCode;
  constructor(code: CommunityErrorCode) {
    super(code);
    this.name = "CommunityError";
    this.code = code;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function readType(value: unknown): ActivityType {
  if (
    !isRecord(value) ||
    typeof value.id !== "string" ||
    typeof value.label_es !== "string" ||
    typeof value.is_other !== "boolean"
  )
    throw new Error("Malformed community activity type.");
  return {
    id: value.id,
    label_es: value.label_es,
    label_en: typeof value.label_en === "string" ? value.label_en : "",
    is_other: value.is_other,
    sort: typeof value.sort === "number" ? value.sort : 0,
  };
}
function readZone(value: unknown): ActivityZone {
  if (!isRecord(value) || typeof value.id !== "string" || typeof value.code !== "string")
    throw new Error("Malformed community zone.");
  return {
    id: value.id,
    code: value.code,
    quadrant_code: typeof value.quadrant_code === "string" ? value.quadrant_code : "",
  };
}
function versionOf(value: unknown, what: string): string {
  if (!isRecord(value) || typeof value.version !== "string" || !value.version)
    throw new Error(`Malformed ${what} snapshot.`);
  return value.version;
}
/** The catalog snapshot is an object at runtime (docs/sync.md), whatever the generated type says. */
export function readOptions(input: {
  readonly catalog: unknown;
  readonly rules: unknown;
  readonly zones: readonly unknown[];
}): CommunityOptions {
  const catalogs =
    isRecord(input.catalog) && Array.isArray(input.catalog.catalogs) ? input.catalog.catalogs : [];
  const entry: unknown = catalogs.find(
    (item) => isRecord(item) && item.slug === "community-activity-type",
  );
  const items = isRecord(entry) && Array.isArray(entry.items) ? entry.items.map(readType) : [];
  return {
    catalogVersion: versionOf(input.catalog, "catalog"),
    rulesVersion: versionOf(input.rules, "rules"),
    types: [...items].sort(
      (left, right) => Number(left.is_other) - Number(right.is_other) || left.sort - right.sort,
    ),
    zones: input.zones.map(readZone),
  };
}
/** Parses the cached copy; anything unexpected reads as no cache. */
export function readCachedOptions(raw: string | null): CommunityOptions | null {
  if (raw === null) return null;
  const value: unknown = JSON.parse(raw);
  if (!isRecord(value) || !Array.isArray(value.types) || !Array.isArray(value.zones)) return null;
  if (typeof value.catalogVersion !== "string" || typeof value.rulesVersion !== "string")
    return null;
  return {
    catalogVersion: value.catalogVersion,
    rulesVersion: value.rulesVersion,
    types: value.types.map(readType),
    zones: value.zones.map(readZone),
  };
}

/** The empty form; the caller adds the event id and the device time. */
export const BLANK_FORM = {
  typeId: null,
  zoneId: null,
  attendance: 0,
  agreements: "",
  otherText: "",
  incidentId: null,
} as const;

/** What the form shows and allows: the Other text appears for an "Other" type, Save needs type and block. */
export function formFacts(
  options: CommunityOptions | null,
  draft: CommunityDraft,
): { readonly needsOther: boolean; readonly canSave: boolean } {
  const type = options?.types.find((item) => item.id === draft.typeId);
  const needsOther = type?.is_other === true;
  const hasText = draft.otherText.trim().length > 0;
  return {
    needsOther,
    canSave: type !== undefined && draft.zoneId !== null && (!needsOther || hasText),
  };
}

function checkText(draft: CommunityDraft, type: ActivityType): void {
  if (type.is_other && draft.otherText.trim() === "") throw new CommunityError("other_required");
  const longest = Math.max(draft.agreements.trim().length, draft.otherText.trim().length);
  if (longest > MAX_COMMUNITY_TEXT) throw new CommunityError("text_long");
}

/** Checks the draft against the cached catalog and the courier's own zones and incidents. */
export function validateDraft(input: {
  readonly draft: CommunityDraft;
  readonly options: CommunityOptions;
  readonly incidentIds: readonly string[];
}): { readonly type: ActivityType; readonly zone: ActivityZone } {
  const { draft, options, incidentIds } = input;
  const type = options.types.find((item) => item.id === draft.typeId);
  if (!type) throw new CommunityError("type_required");
  const zone = options.zones.find((item) => item.id === draft.zoneId);
  if (!zone) throw new CommunityError("zone_required");
  if (!Number.isSafeInteger(draft.attendance) || draft.attendance < 0)
    throw new CommunityError("attendance_invalid");
  checkText(draft, type);
  if (draft.incidentId !== null && !incidentIds.includes(draft.incidentId))
    throw new CommunityError("incident_unavailable");
  return { type, zone };
}

/** `community.activity` schema 1: closed aggregate fields, no resident identity of any kind. */
export function communityEvent(input: {
  readonly draft: CommunityDraft;
  readonly options: CommunityOptions;
  readonly incidentIds: readonly string[];
  readonly shiftId: string | null;
  readonly deviceTime: string;
}): FieldEventEnvelope {
  const { draft, options, shiftId, deviceTime } = input;
  const { type, zone } = validateDraft(input);
  return {
    id: draft.eventId,
    type: "community.activity",
    schema_version: 1,
    device_time: deviceTime,
    shift_id: shiftId,
    gps: null,
    rules_version: options.rulesVersion,
    catalog_version: options.catalogVersion,
    manual_capture: true,
    voids_event_id: null,
    payload: {
      type_id: type.id,
      zone_id: zone.id,
      attendance: draft.attendance,
      agreements: draft.agreements.trim(),
      other_text: type.is_other ? draft.otherText.trim() : "",
      incident_id: draft.incidentId,
    },
  };
}
