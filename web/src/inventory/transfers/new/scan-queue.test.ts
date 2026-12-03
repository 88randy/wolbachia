import { expect, test } from "vitest";
import { createScanQueue } from "./scan-queue";

function deferred() {
  let release: () => void = () => undefined;
  const promise = new Promise<void>((resolve) => {
    release = resolve;
  });
  return { promise, release };
}

test("a burst of scans resolves one at a time in reading order and none is lost", async () => {
  const gates = new Map([
    ["A", deferred()],
    ["B", deferred()],
    ["C", deferred()],
  ]);
  const started: string[] = [];
  const finished: string[] = [];
  const queue = createScanQueue(
    async (code) => {
      started.push(code);
      await gates.get(code)?.promise;
      finished.push(code);
    },
    () => undefined,
  );
  queue.push("A");
  queue.push("B");
  queue.push("C");
  await Promise.resolve();
  expect(started).toEqual(["A"]);
  gates.get("A")?.release();
  await expect.poll(() => started).toEqual(["A", "B"]);
  gates.get("B")?.release();
  await expect.poll(() => started).toEqual(["A", "B", "C"]);
  gates.get("C")?.release();
  await expect.poll(() => finished).toEqual(["A", "B", "C"]);
});

test("a failed code does not block the next one", async () => {
  const done: string[] = [];
  const queue = createScanQueue(
    (code) => {
      if (code === "BAD") return Promise.reject(new Error("synthetic"));
      done.push(code);
      return Promise.resolve();
    },
    () => undefined,
  );
  queue.push("BAD");
  queue.push("OK");
  await expect.poll(() => done).toEqual(["OK"]);
});

test("clearing drops the waiting codes, aborts the one in flight and keeps the queue usable", async () => {
  const gate = deferred();
  const signals: AbortSignal[] = [];
  const done: string[] = [];
  const counts: number[] = [];
  const queue = createScanQueue(
    async (code, signal) => {
      signals.push(signal);
      if (code === "A") await gate.promise;
      done.push(code);
    },
    (count) => counts.push(count),
  );
  queue.push("A");
  queue.push("B");
  await Promise.resolve();
  queue.clear();
  expect(signals[0]?.aborted).toBe(true);
  gate.release();
  await expect.poll(() => done).toEqual(["A"]);
  queue.push("C");
  await expect.poll(() => done).toEqual(["A", "C"]);
  expect(signals[1]?.aborted).toBe(false);
  expect(counts.at(-1)).toBe(0);
});
