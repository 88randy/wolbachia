import type { ReactNode } from "react";
import { renderHook } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import { InventoryDraftMemory, inventoryDraftMemory } from "../../use-inventory-draft";
import { usePreparationMemory } from "./preparation-memory";
import {
  preparationStock,
  PREPARATION_ORIGIN,
  PREPARATION_DESTINATION,
} from "./preparation-fixtures";
import { choiceKey } from "./transfer-draft";

vi.mock("../../../format/use-time-zone", () => ({
  useOrganizationTimeZone: () => "America/Mexico_City",
}));

test("a committed preparation keeps its original memory while mounted and starts clean only on the next mount", () => {
  const owner = inventoryDraftMemory();
  owner.preparation = {
    folio: "T-COMMITTED",
    draft: {
      originId: PREPARATION_ORIGIN,
      destinationId: PREPARATION_DESTINATION,
      lines: [{ key: "retained-line", choiceId: choiceKey(preparationStock), quantity: "1" }],
    },
    choices: new Map([[choiceKey(preparationStock), preparationStock]]),
  };
  const wrapper = ({ children }: { children: ReactNode }) => (
    <InventoryDraftMemory value={owner}>{children}</InventoryDraftMemory>
  );
  const mounted = renderHook(() => usePreparationMemory(), { wrapper });
  const original = mounted.result.current.memory;
  original.isCommitted = true;
  mounted.rerender();
  expect(mounted.result.current.memory).toBe(original);
  expect(owner.preparation).toBe(original);
  expect(mounted.result.current.memory.folio).toBe("T-COMMITTED");
  mounted.unmount();

  const next = renderHook(() => usePreparationMemory(), { wrapper });
  expect(next.result.current.memory).not.toBe(original);
  expect(next.result.current.memory.folio).not.toBe("T-COMMITTED");
  expect(next.result.current.memory.draft).toMatchObject({
    originId: "",
    destinationId: "",
    lines: [{ choiceId: "", quantity: "" }],
  });
  expect(next.result.current.memory.choices.size).toBe(0);
  expect(next.result.current.memory.attempt).toBeUndefined();
});
