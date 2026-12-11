import { useState } from "react";
import { todayIn } from "../../format/time-zone";
import { useOrganizationTimeZone } from "../../format/use-time-zone";

/** A calendar day in the organization's zone, starting today, with the latest day it may be. */
export function usePcrDate() {
  const timeZone = useOrganizationTimeZone();
  const [date, setDate] = useState(() => todayIn(timeZone));
  return { date, setDate, timeZone, today: todayIn(timeZone) };
}
