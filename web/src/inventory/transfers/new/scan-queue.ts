export interface ScanQueue<T = string> {
  push: (item: T) => void;
  /** Drops what is waiting and aborts the code in flight; the queue stays usable. */
  clear: () => void;
}

type Run<T> = (item: T, signal: AbortSignal) => Promise<void>;

/** Runs one code; `run` owns its error reporting, so a failure never reaches the loop. */
async function runSafely<T>(run: Run<T>, item: T, signal: AbortSignal) {
  try {
    await run(item, signal);
  } catch {
    // reported by run
  }
}

/**
 * Scans resolve one at a time, in the order they were read, so a rapid burst from a keyboard
 * wedge is never lost or reordered. A failed code never blocks the next one. `onWaiting` gets
 * how many codes still wait behind the one in flight.
 */
export function createScanQueue<T = string>(
  run: Run<T>,
  onWaiting: (count: number) => void,
): ScanQueue<T> {
  const waiting: T[] = [];
  let isRunning = false;
  let controller = new AbortController();
  const drain = async () => {
    if (isRunning) return;
    isRunning = true;
    for (let item = waiting.shift(); item !== undefined; item = waiting.shift()) {
      onWaiting(waiting.length);
      await runSafely(run, item, controller.signal);
    }
    isRunning = false;
  };
  return {
    push: (item) => {
      waiting.push(item);
      onWaiting(waiting.length);
      void drain();
    },
    clear: () => {
      waiting.length = 0;
      controller.abort();
      controller = new AbortController();
      onWaiting(0);
    },
  };
}
