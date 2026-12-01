import type { MessageKey } from "@wolbachia/i18n";

export interface MotorcycleChangeFacts {
  from: string;
  fromKm: number;
  to: string;
  toKm: number;
  reason: MessageKey;
  note: string;
  severeChecks: number;
}

const REASONS: Record<string, MessageKey> = {
  breakdown: "reviews.change.reason.breakdown",
  flat_tire: "reviews.change.reason.flatTire",
  other: "reviews.change.reason.other",
};

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null;

function severeCount(checks: unknown): number {
  return Array.isArray(checks)
    ? checks.filter((c) => isRecord(c) && c.result === "severe").length
    : 0;
}

/** The OpenAPI payload is untyped (`{}`): read only the fields the backend serializer guarantees. */
export function motorcycleChangeFacts(
  eventType: string,
  payload: unknown,
): MotorcycleChangeFacts | null {
  if (eventType !== "shift.motorcycle_change" || !isRecord(payload)) return null;
  const { from_motorcycle_code: from, to_motorcycle_code: to } = payload;
  const { from_odometer_km: fromKm, to_odometer_km: toKm } = payload;
  if (
    typeof from !== "string" ||
    typeof to !== "string" ||
    typeof fromKm !== "number" ||
    typeof toKm !== "number"
  ) {
    return null;
  }
  return {
    from,
    fromKm,
    to,
    toKm,
    reason: REASONS[String(payload.reason_code)] ?? "reviews.change.reason.unknown",
    note: typeof payload.note === "string" ? payload.note : "",
    severeChecks: severeCount(payload.to_checks),
  };
}
