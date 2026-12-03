export interface ScanQueue {
  push: (code: string) => void;
  /** Drops what is waiting and aborts the code in flight; the queue stays usable. */
  clear: () => void;
}

type Run = (code: string, signal: AbortSignal) => Promise<void>;

/** Runs one code; `run` owns its error reporting, so a failure never reaches the loop. */
async function runSafely(run: Run, code: string, signal: AbortSignal) {
  try {
    await run(code, signal);
  } catch {
    // reported by run
  }
}

/**
 * Scans resolve one at a time, in the order they were read, so a rapid burst from a keyboard
 * wedge is never lost or reordered. A failed code never blocks the next one. `onWaiting` gets
 * how many codes still wait behind the one in flight.
 */
export function createScanQueue(run: Run, onWaiting: (count: number) => void): ScanQueue {
  const waiting: string[] = [];
  let isRunning = false;
  let controller = new AbortController();
  const drain = async () => {
    if (isRunning) return;
    isRunning = true;
    for (let code = waiting.shift(); code !== undefined; code = waiting.shift()) {
      onWaiting(waiting.length);
      await runSafely(run, code, controller.signal);
    }
    isRunning = false;
  };
  return {
    push: (code) => {
      waiting.push(code);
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
