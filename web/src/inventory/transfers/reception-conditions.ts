import type { Schemas } from "@wolbachia/api-client";
import { conditionInstant } from "../conditions/condition-instant";
import { protocolValuesOf } from "../inventory-protocol";
import type { ReceptionDraft } from "./transfer-reception";

/** Both daily protocol slots of a biological lot are read at the receiving place. */
export const READING_SLOTS = [0, 1] as const;
type ReadingRow = Schemas["ReceiptConditionRequest"];
export interface ReceptionLot {
  id: string;
  code: string;
  /** Minutes of the day per slot; empty when the lot's protocol could not be read. */
  windows: readonly (readonly [number, number])[];
}
export function readingKey(lotId: string, slot: number) {
  return `${lotId}:${String(slot)}`;
}
/** A lot that could not be read counts as biological: the server is the one that exempts it. */
export function receptionLotOf(line: Schemas["TransferLine"], lot: Schemas["Lot"] | null) {
  if (lot?.supply_version.is_biological === false) return null;
  const protocol = lot?.supply_version.protocol;
  const windows = protocol ? (protocolValuesOf(protocol)?.reading_windows ?? []) : [];
  return { id: line.lot_id, code: line.lot_code, windows } satisfies ReceptionLot;
}
function isNumber(value: string, min = -Infinity, max = Infinity) {
  const number = Number(value);
  return value.trim() !== "" && Number.isFinite(number) && number >= min && number <= max;
}
function readingRow(
  draft: ReceptionDraft,
  key: { lotId: string; slot: number },
  timeZone: string,
): ReadingRow | null {
  const reading = draft.readings[readingKey(key.lotId, key.slot)];
  const instant = reading && conditionInstant({ day: "", time: reading.time }, timeZone);
  if (!reading || !instant) return null;
  if (!isNumber(reading.temperature_c) || !isNumber(reading.humidity_pct, 0, 100)) return null;
  return {
    lot_id: key.lotId,
    device_time: instant,
    temperature_c: reading.temperature_c.trim(),
    humidity_pct: reading.humidity_pct.trim(),
  };
}
/** The request rows, or null while any slot of any lot lacks a valid time or value. */
export function receiptReadings(
  draft: ReceptionDraft,
  lots: readonly ReceptionLot[],
  timeZone: string,
): ReadingRow[] | null {
  const rows = lots.flatMap((lot) =>
    READING_SLOTS.map((slot) => readingRow(draft, { lotId: lot.id, slot }, timeZone)),
  );
  return rows.every((row): row is ReadingRow => row !== null) ? rows : null;
}
