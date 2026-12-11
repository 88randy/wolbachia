import { zonedLocalToIso } from "../../format/time-zone";

/** A picked date at noon in the organization's zone (never the future): what the staff wrote. */
export function dateToInstant(value: string, timeZone: string): string | null {
  const picked = value ? zonedLocalToIso(`${value}T12:00`, timeZone) : null;
  if (picked === null) return null;
  return Date.parse(picked) > Date.now() ? new Date().toISOString() : picked;
}
