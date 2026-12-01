import assert from "node:assert/strict";
import { test } from "node:test";
import { messages } from "@wolbachia/i18n";
import { componentHarness } from "./support/m-09-render.ts";
import type { RenderNode } from "./support/m-09-render.ts";

const PATH = "mobile/src/features/shift-open/HomeTiles.tsx";
const STUBS = {
  "services-context.ts": {
    useServices: () => ({
      auth: { subscribe: () => () => undefined, getSnapshot: () => ({ profile: null }) },
    }),
  },
  react: {
    useState: (value: unknown) => [value, () => undefined],
    useSyncExternalStore: (_s: unknown, get: () => unknown) => get(),
  },
};

function tile(nodes: readonly RenderNode[], label: string): RenderNode {
  const found = nodes.find(
    (node) =>
      node.props.accessibilityRole === "button" &&
      String(node.props.accessibilityLabel).includes(label),
  );
  assert.ok(found, label);
  return found;
}

void test("after a severe change Cambiar moto stays enabled while Combustible is disabled with its reason", () => {
  for (const locale of ["es-MX", "en"] as const) {
    const m = messages[locale];
    const render = componentHarness({
      locale,
      scheme: "light",
      fontScale: 1.3,
      stubs: STUBS,
    }).render;
    const nodes = render(PATH, "HomeTiles", {
      canCapture: false,
      canChange: true,
      hasShift: true,
      lock: { kind: "blocked", gate: "severe" },
    });
    const change = tile(nodes, m["courier.tile.changeMoto"]);
    const fuel = tile(nodes, m["courier.tile.fuel"]);
    assert.equal(
      (change.props.accessibilityState as { disabled?: boolean }).disabled ?? false,
      false,
    );
    assert.equal((fuel.props.accessibilityState as { disabled?: boolean }).disabled, true);
    assert.ok(String(fuel.props.accessibilityLabel).includes(m["courier.tile.lockedBlocked"]));
  }
});
