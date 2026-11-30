import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { test } from "node:test";
import ts from "typescript";
import type { DayLines } from "../src/features/calendar/use-day-lines.ts";
import { deferred } from "./support/auth-fakes.ts";

/** Drives the actual hook's effect cleanup and async reads without a clock or native renderer. */
function dayLinesHarness() {
  let state: unknown = null,
    deps: readonly unknown[] = [];
  let cleanup: (() => void) | undefined,
    revision = 0;
  const pending: ReturnType<typeof deferred<DayLines>>[] = [];
  const track = {
    subscribe: () => () => undefined,
    getSnapshot: () => ({ revision }),
    linesForDay: () => {
      const next = deferred<DayLines>();
      pending.push(next);
      return next.promise;
    },
  };
  const react = {
    useState: () => [
      state,
      (value: unknown) => {
        state = value;
      },
    ],
    useSyncExternalStore: (_subscribe: unknown, getSnapshot: () => unknown) => getSnapshot(),
    useEffect: (effect: () => (() => void) | undefined, nextDeps: readonly unknown[]) => {
      if (nextDeps.every((value, index) => value === deps[index])) return;
      cleanup?.();
      cleanup = effect();
      deps = nextDeps;
    },
  };
  const source = readFileSync(
    new URL("../src/features/calendar/use-day-lines.ts", import.meta.url),
    "utf8",
  );
  const compiled = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS },
  }).outputText;
  const exports: Record<string, unknown> = {};
  runInNewContext(compiled, {
    exports,
    require: (name: string) => (name === "react" ? react : { useServices: () => ({ track }) }),
  });
  const readLines =
    exports.useDayLines as typeof import("../src/features/calendar/use-day-lines.ts").useDayLines;
  return {
    pending,
    draw: (owner: string) => readLines("2026-11-05", "America/Merida", owner),
    invalidate: () => {
      revision++;
    },
  };
}

void test("P33b cached lines are hidden on owner/session change and late old reads cannot republish", async () => {
  const harness = dayLinesHarness();
  const linesA: DayLines = [
      [
        [-99, 19],
        [-99.1, 19.1],
      ],
    ],
    linesB: DayLines = [
      [
        [-98, 18],
        [-98.1, 18.1],
      ],
    ];
  assert.equal(harness.draw("owner-a/session-a"), null);
  harness.pending[0]?.resolve(linesA);
  await harness.pending[0]?.promise;
  assert.equal(harness.draw("owner-a/session-a"), linesA);
  harness.invalidate();
  harness.draw("owner-a/session-a");
  assert.equal(harness.draw("owner-b/session-b"), null, "cached A line never accompanies B points");
  harness.pending[2]?.resolve(linesB);
  await harness.pending[2]?.promise;
  harness.pending[1]?.resolve(linesA);
  await harness.pending[1]?.promise;
  assert.equal(harness.draw("owner-b/session-b"), linesB);
});
