import type { Eligibility, Certification, EvaluationFeedback, OwnPlace } from "./types.ts";
import {
  readRecord,
  readUuid,
  readBoolean,
  nullable,
  readInstant,
  readNonempty,
  readString,
  requireFields,
  readPositiveInteger,
  choice,
} from "../ovitrap-lifecycle/contract-readers.ts";

function strings(value: unknown): string[] {
  if (!Array.isArray(value)) throw new Error("Invalid training list.");
  return (value as unknown[]).map(readString);
}
function uuids(value: unknown): string[] {
  return strings(value).map(readUuid);
}

export function readEligibility(value: unknown): Eligibility {
  const row = readRecord(value);
  requireFields(row, {
    id: readUuid,
    subject_id: readUuid,
    organization_id: readUuid,
    action: readNonempty,
    center_id: readUuid,
    quadrant_id: nullable(readUuid),
    training_eligible: readBoolean,
    requirement_version_id: nullable(readUuid),
    certification_ids: uuids,
    training_version_ids: uuids,
    revocation_ids: uuids,
    valid_from: nullable(readInstant),
    valid_until: nullable(readInstant),
    next_change_at: nullable(readInstant),
    blockers: strings,
    assessment_receipt: nullable(readUuid),
    version: readNonempty,
  });
  // Display labels (#460) are optional: rows cached before them carry none.
  if (row.center_code !== undefined) readNonempty(row.center_code);
  if (row.quadrant_code !== undefined) nullable(readNonempty)(row.quadrant_code);
  return { ...row } as Eligibility;
}
function place(value: unknown): OwnPlace {
  const row = readRecord(value);
  return {
    id: readUuid(row.id),
    code: readNonempty(row.code),
    ...(row.name === undefined ? {} : { name: readString(row.name) }),
  };
}
/** Read a key only when the server's visibility projection included it. */
function present<Key extends string, Result>(
  row: Record<string, unknown>,
  key: Key,
  read: (value: unknown) => Result,
): Partial<Record<Key, Result>> {
  return key in row ? ({ [key]: read(row[key]) } as Record<Key, Result>) : {};
}
const CERTIFICATE_STATES = ["valid", "expired", "revoked", "future"] as const;
const OUTCOMES = ["incomplete", "pass", "low", "critical_failure"] as const;
export function readCertification(value: unknown): Certification {
  const row = readRecord(value);
  const course = readRecord(row.course);
  return {
    id: readUuid(row.id),
    course: {
      code: readNonempty(course.code),
      ...present(course, "name", readString),
    },
    center: place(row.center),
    quadrant: nullable(place)(row.quadrant),
    ...present(row, "state", choice(CERTIFICATE_STATES)),
    ...present(row, "valid_from", readInstant),
    ...present(row, "valid_to", readInstant),
    ...present(row, "revoked_from", nullable(readInstant)),
  };
}
function history(value: unknown): NonNullable<EvaluationFeedback["history"]> {
  if (!Array.isArray(value)) throw new Error("Invalid evaluation history.");
  return (value as unknown[]).map((entry) => {
    const row = readRecord(entry);
    return {
      revision: readPositiveInteger(row.revision),
      observed_at: readInstant(row.observed_at),
      recorded_at: readInstant(row.recorded_at),
      outcome: choice(OUTCOMES)(row.outcome),
      corrected: readBoolean(row.corrected),
      reason_code: nullable(readNonempty)(row.reason_code),
    };
  });
}
function voidFact(value: unknown): EvaluationFeedback["void"] {
  if (value === null) return null;
  const row = readRecord(value);
  return { reason_code: readNonempty(row.reason_code), recorded_at: readInstant(row.recorded_at) };
}
/** Raw section scores and critical responses are never cached, even when the projection allows them. */
export function readEvaluation(value: unknown): EvaluationFeedback {
  const row = readRecord(value);
  const rubric = readRecord(row.rubric);
  return {
    id: readUuid(row.id),
    rubric: { code: readNonempty(rubric.code), name: readString(rubric.name) },
    center: place(row.center),
    quadrant: nullable(place)(row.quadrant),
    observed_at: nullable(readInstant)(row.observed_at),
    revision: readPositiveInteger(row.revision),
    voided: readBoolean(row.voided),
    ...present(row, "outcome", choice(OUTCOMES)),
    ...present(row, "score", nullable(readNonempty)),
    ...present(row, "observations", nullable(readString)),
    ...present(row, "evaluator_name", nullable(readString)),
    ...present(row, "history", history),
    ...present(row, "void", voidFact),
  };
}
