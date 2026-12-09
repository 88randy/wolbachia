import type { Schemas } from "@wolbachia/api-client";
import type { Transfer } from "./transfer-query";
import { quantityText, quantityUnits } from "./transfer-quantities";
/** One daily reading of a lot, typed at the receiving place (time is the organization's wall clock). */
export interface ReadingDraft {
  time: string;
  temperature_c: string;
  humidity_pct: string;
}
export interface ReceptionDraft {
  scanned: Schemas["ClosedScanRequest"][];
  photos: Record<string, string>;
  signature: string;
  /** Readings by `readingKey(lot, slot)`. */
  readings: Record<string, ReadingDraft>;
  /** Scan id of the unknown label waiting for its right label; empty when none. */
  correcting: string;
}
export const NOTE_MAX_LENGTH = 500;
type UnknownScan = Schemas["UnidentifiedExtraRequest"];
export function unknownScans(draft: ReceptionDraft) {
  return draft.scanned.filter((scan): scan is UnknownScan => scan.kind === "unidentified_extra");
}
/** An unknown label with no right label stays an observation, and an observation needs its note. */
export function hasUnknownWithoutNote(draft: ReceptionDraft) {
  return unknownScans(draft).some(
    (scan) => !scan.replaced_by_line_id && (scan.note ?? "").trim() === "",
  );
}
function unknownPhotos(draft: ReceptionDraft) {
  return unknownScans(draft).flatMap((scan) => scan.evidence_ids ?? []);
}
function updateUnknown(draft: ReceptionDraft, scanId: string, patch: Partial<UnknownScan>) {
  return {
    ...draft,
    scanned: draft.scanned.map((scan) =>
      scan.kind === "unidentified_extra" && scan.scan_id === scanId ? { ...scan, ...patch } : scan,
    ),
  };
}
export function setUnknownNote(draft: ReceptionDraft, scanId: string, note: string) {
  return updateUnknown(draft, scanId, { note: note.slice(0, NOTE_MAX_LENGTH) });
}
export function setUnknownPhoto(draft: ReceptionDraft, scanId: string, id: string) {
  return updateUnknown(draft, scanId, { evidence_ids: id ? [id] : [] });
}
export function startCorrection(draft: ReceptionDraft, scanId: string) {
  return { ...draft, correcting: scanId };
}
export function setReading(
  draft: ReceptionDraft,
  key: string,
  patch: Partial<ReadingDraft>,
): ReceptionDraft {
  const current = draft.readings[key] ?? { time: "", temperature_c: "", humidity_pct: "" };
  return { ...draft, readings: { ...draft.readings, [key]: { ...current, ...patch } } };
}
export function receivedUnits(draft: ReceptionDraft, lineId: string) {
  return draft.scanned.reduce(
    (sum, scan) =>
      sum +
      (scan.kind === "expected" && scan.line_id === lineId
        ? (quantityUnits(scan.quantity) ?? 0n)
        : 0n),
    0n,
  );
}
export function missingLines(transfer: Transfer, draft: ReceptionDraft) {
  return transfer.lines.flatMap((line) => {
    const difference = (quantityUnits(line.quantity) ?? 0n) - receivedUnits(draft, line.id);
    const photo = draft.photos[line.id];
    return difference > 0n
      ? [
          {
            line_id: line.id,
            quantity: quantityText(difference),
            evidence_ids: photo ? [photo] : [],
          },
        ]
      : [];
  });
}
/** Only a line proven by the scoped resolver is expected; literals alone never grant credit. */
export function appendScan(
  transfer: Transfer,
  draft: ReceptionDraft,
  input: { code: string; quantity: string; lineId?: string },
) {
  const code = input.code.trim();
  const units = quantityUnits(input.quantity);
  if (!code || units === null || units <= 0n) return { draft, result: "invalid" as const };
  const line = transfer.lines.find((line) => line.id === input.lineId);
  if (!line) return appendUnknown(draft, input);
  const next = appendExpected(line, draft, { quantity: input.quantity, units });
  // The right label closes the correction: the unknown scan points at the line that replaced it.
  return next.result === "accepted" && draft.correcting
    ? {
        ...next,
        draft: {
          ...updateUnknown(next.draft, draft.correcting, { replaced_by_line_id: line.id }),
          correcting: "",
        },
      }
    : next;
}
function appendExpected(
  line: Schemas["TransferLine"],
  draft: ReceptionDraft,
  input: { quantity: string; units: bigint },
) {
  const { units } = input;
  const current = receivedUnits(draft, line.id);
  if (line.piece_id && current > 0n) return { draft, result: "duplicate" as const };
  if (
    (line.piece_id && units !== SCALE_UNIT) ||
    current + units > (quantityUnits(line.quantity) ?? 0n)
  )
    return { draft, result: "invalid" as const };
  const scan: Schemas["ExpectedScanRequest"] = {
    kind: "expected",
    scan_id: crypto.randomUUID(),
    line_id: line.id,
    quantity: input.quantity,
  };
  return { draft: { ...draft, scanned: [...draft.scanned, scan] }, result: "accepted" as const };
}
const SCALE_UNIT = 1_000_000n;
function appendUnknown(draft: ReceptionDraft, input: { code: string; quantity: string }) {
  const scan: Schemas["UnidentifiedExtraRequest"] = {
    kind: "unidentified_extra",
    scan_id: crypto.randomUUID(),
    unidentified_code: input.code.trim(),
    quantity: input.quantity,
  };
  return { draft: { ...draft, scanned: [...draft.scanned, scan] }, result: "extra" as const };
}
/** An empty note is not sent: the server treats a present note as text to keep. */
function cleanScan(scan: Schemas["ClosedScanRequest"]): Schemas["ClosedScanRequest"] {
  if (scan.kind !== "unidentified_extra") return scan;
  const { note, ...rest } = scan;
  return note?.trim() ? { ...rest, note: note.trim() } : rest;
}
export function receptionBody(
  transfer: Transfer,
  draft: ReceptionDraft,
  readings: Schemas["ReceiptConditionRequest"][] = [],
): Schemas["ReceiveTransferRequest"] {
  return {
    command_id: crypto.randomUUID(),
    expected_revision: transfer.revision,
    signature_upload_id: draft.signature,
    scanned: draft.scanned.map(cleanScan),
    missing: missingLines(transfer, draft),
    evidence_ids: [
      ...new Set([...Object.values(draft.photos), ...unknownPhotos(draft)].filter(Boolean)),
    ],
    ...(readings.length > 0 ? { condition_readings: readings } : {}),
  };
}

/** A fresh reception records physical observations; the expected manifest is shown separately. */
export function newReceptionDraft(): ReceptionDraft {
  return { scanned: [], photos: {}, signature: "", readings: {}, correcting: "" };
}

/** The person says how much of one line really arrived; its earlier scans are replaced by it. */
export function setLineReceived(
  transfer: Transfer,
  draft: ReceptionDraft,
  input: { lineId: string; quantity: string },
) {
  const line = transfer.lines.find((item) => item.id === input.lineId);
  const units = quantityUnits(input.quantity.trim() === "" ? "0" : input.quantity.trim());
  const expected = line ? quantityUnits(line.quantity) : null;
  if (!line || units === null || expected === null || units > expected)
    return { draft, result: "invalid" as const };
  const kept = draft.scanned.filter(
    (scan) => !(scan.kind === "expected" && scan.line_id === line.id),
  );
  if (units === 0n) return { draft: { ...draft, scanned: kept }, result: "accepted" as const };
  const scan: Schemas["ExpectedScanRequest"] = {
    kind: "expected",
    scan_id: crypto.randomUUID(),
    line_id: line.id,
    quantity: quantityText(units),
  };
  return { draft: { ...draft, scanned: [...kept, scan] }, result: "accepted" as const };
}
