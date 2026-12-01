import type { locationMessage } from "./location-presentation.ts";
import { locationMessage as messageForLocation } from "./location-presentation.ts";

/** Good fixes stay quiet; weak/stale feedback does not require tapping locate. */
export function passiveMapLocationNotice(input: Parameters<typeof locationMessage>[0]) {
  if (input.state.kind === "stale") return messageForLocation(input);
  if (input.state.kind !== "granted") return null;
  const accuracy = input.state.fix.accuracy_m;
  return accuracy !== null && input.maxAccuracyM !== null && accuracy > input.maxAccuracyM
    ? messageForLocation(input)
    : null;
}
