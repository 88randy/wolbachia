import { useRelativeClock } from "../analytics/use-relative-clock";
import { DEFAULT_TIME_ZONE } from "../format/time-zone";
import { useMe } from "../session/use-me";
import type { TaskClock } from "./task-lateness";

/** A ticking, injectable organization clock shared by the plan and live task labels. */
export function useTaskClock(now?: number): TaskClock {
  const me = useMe();
  return {
    now: useRelativeClock(now),
    timeZone: me.organization?.timezone ?? DEFAULT_TIME_ZONE,
    convention: me.organization?.epi_week ?? "iso",
  };
}
