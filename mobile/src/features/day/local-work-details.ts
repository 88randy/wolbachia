import type { SqlRow } from "../../db/sql.ts";
import type { LocalWork } from "./types.ts";
import { isRecord } from "./assignment-parser.ts";
import { captureLocalDate } from "./capture-local-date.ts";

export function workText(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}
function nestedRecord(value: unknown): Record<string, unknown> {
  return isRecord(value) ? value : {};
}
function findingResult(draft: Record<string, unknown>): LocalWork["result"] {
  const catalog = nestedRecord(draft.catalog);
  const options = catalog.findings ?? catalog[String(draft.kind)];
  const code = draft.finding ?? draft.reasonCode;
  const finding = Array.isArray(options)
    ? (options.find((item: unknown) => isRecord(item) && item.code === code) as unknown)
    : null;
  if (!isRecord(finding)) return null;
  const es = workText(finding.label_es);
  return es === null ? null : { es, en: workText(finding.label_en) ?? es };
}
/** Archived finding labels and captured time remain independent of current catalog names. */
export function capturedWorkDetails(value: unknown) {
  const draft = nestedRecord(value);
  const assignment = nestedRecord(draft.assignment);
  const source = nestedRecord(draft.source);
  const organization = nestedRecord(assignment.organization ?? source.organization);
  const pins = nestedRecord(draft.pins);
  const task = nestedRecord(pins.task);
  const point = nestedRecord(draft.point);
  const time = workText(draft.deviceTime);
  return {
    draft,
    action: workText(draft.mode) ?? workText(draft.kind) ?? (draft.pins ? "release" : null),
    pointId: workText(point.id) ?? workText(task.point_id),
    taskId: workText(task.id),
    capturedTime: time,
    captureDate:
      time === null ? null : captureLocalDate(time, organization.timezone ?? draft.timezone),
    result: findingResult(draft),
  };
}
export function readCaptureDraft(row: SqlRow): unknown {
  return typeof row.capture_draft === "string" ? (JSON.parse(row.capture_draft) as unknown) : null;
}
