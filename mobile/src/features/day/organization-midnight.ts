import { validZone, wallClock } from "../../wall-clock.ts";

/** Two offset passes use the offset at the due instant, rather than today's (which may differ across DST). */
export function organizationMidnight(date: string, timeZone: string): number {
  const zone = validZone(timeZone);
  const wanted = Date.parse(`${date}T00:00:00Z`);
  const first = wanted - (wallClock(wanted, zone) - wanted);
  return wanted - (wallClock(first, zone) - first);
}
