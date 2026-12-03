import { expect, test } from "vitest";
import { voidReasonText } from "./void-reason-text";

const labels: Record<string, string> = { "data-entry-error": "Error de captura", other: "Otro" };
const labelOf = (code: string) => labels[code] ?? code;

test("a stored catalog code reads as its label; typed words and unknown codes stay", () => {
  expect(voidReasonText("se anula. data-entry-error", labelOf)).toBe("se anula. Error de captura");
  expect(voidReasonText("Motivo\ndata-entry-error: dato mal", labelOf)).toBe(
    "Motivo\nError de captura: dato mal",
  );
  expect(voidReasonText("other: algo", labelOf)).toBe("Otro: algo");
  expect(voidReasonText("it is another other case", labelOf)).toBe("it is another other case");
  expect(voidReasonText("unknown-code: x", labelOf)).toBe("unknown-code: x");
});
