/** English messages of the `status` area: exactly the keys of `../es-MX/status.ts`. */
import type { status as source } from "../es-MX/status.ts";

export const status: Record<keyof typeof source, string> = {
  "status.label.voided": "Voided",
  "status.label.unknown": "Unknown status",
};
