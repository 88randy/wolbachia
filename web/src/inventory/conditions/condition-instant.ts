import { todayIn, zonedLocalToIso } from "../../format/time-zone";

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

/**
 * The reading's instant: a calendar day and a time of day on the organization's wall clock,
 * sent as UTC. An empty day means today in that zone; the browser's own zone is never used.
 * A wall time that does not exist (the hour skipped when a zone springs forward) is read with
 * the daylight offset, and a repeated one (the hour after falling back) as its first occurrence,
 * as `zonedLocalToIso` does.
 */
export function conditionInstant(
  { day, time }: { day: string; time: string },
  timeZone: string,
  now: Date = new Date(),
): string | null {
  const date = day || todayIn(timeZone, now);
  if (!DAY.test(date) || !TIME.test(time)) return null;
  return zonedLocalToIso(`${date}T${time}`, timeZone);
}
