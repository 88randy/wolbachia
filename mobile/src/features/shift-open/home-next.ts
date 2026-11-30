import type { ShiftSnapshot } from "./service.ts";
import type { OutboxEvent } from "../../outbox/outbox-event.ts";
import type { Gate } from "./domain.ts";

/** What the "Lo que sigue" card offers on the home screen. Pure, derived from the local shift only. */
export type HomeNext =
  "loading" | "openShift" | "resume" | "retry" | "recover" | "blocked" | "route" | "closed";

function openingNext(opening: OutboxEvent, gate: Gate | null): HomeNext {
  if (opening.status === "rejected")
    return opening.result?.code === "shift_already_open" ? "recover" : "retry";
  return gate === null ? "route" : "blocked";
}

export function homeNext(state: ShiftSnapshot | null): HomeNext {
  if (state === null) return "loading";
  if (state.locallyClosedAt) return "closed";
  if (state.gate === "recover")
    return state.opening && state.opening.status !== "rejected" ? "blocked" : "recover";
  if (state.opening) return openingNext(state.opening, state.gate);
  return state.draft ? "resume" : "openShift";
}
