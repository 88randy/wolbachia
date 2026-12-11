import type { LocationSource, LocationState } from "./location.ts";

/** The app-in-front signal, injected so tests drive it by hand. */
export interface AppStatePort {
  readonly current: () => string;
  readonly onChange: (listener: (state: string) => void) => () => void;
}

export interface LocationSubscriptionInput {
  readonly source: LocationSource;
  /** True only when location is needed now: unlocked with an open shift. */
  readonly isNeeded: boolean;
  readonly publish: (state: LocationState) => void;
  readonly app: AppStatePort;
}

interface Watch {
  generation: number;
  stop: (() => void) | undefined;
}

/** Restarts the source for the current need; a generation cancels late promises. */
function restart(input: LocationSubscriptionInput, watch: Watch): void {
  const { source, isNeeded, publish, app } = input;
  const current = ++watch.generation;
  watch.stop?.();
  watch.stop = undefined;
  if (!isNeeded) {
    publish({ kind: "unavailable" });
    return;
  }
  if (app.current() !== "active") return;
  void source
    .start((fix) => {
      if (current === watch.generation) publish(fix);
    })
    .then((cancel) => {
      if (current !== watch.generation) cancel();
      else watch.stop = cancel;
    })
    .catch(() => {
      if (current === watch.generation) publish({ kind: "noFix" });
    });
}

/**
 * Starts the source when location is needed and the app is in front. "searching" only ever comes
 * from a source that has started. When location is not needed the state is "unavailable", which
 * shows no banner. A generation cancels late promises.
 */
export function subscribeLocation(input: LocationSubscriptionInput): () => void {
  const watch: Watch = { generation: 0, stop: undefined };
  restart(input, watch);
  // Only a real change between in front and not in front restarts the watch.
  let wasActive = input.app.current() === "active";
  const remove = input.app.onChange((state) => {
    const isActive = state === "active";
    if (isActive === wasActive) return;
    wasActive = isActive;
    restart(input, watch);
  });
  return () => {
    watch.generation += 1;
    watch.stop?.();
    remove();
  };
}
