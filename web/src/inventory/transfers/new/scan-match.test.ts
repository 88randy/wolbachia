import { expect, test } from "vitest";
import { preparationStock as piece } from "./preparation-fixtures";
import { matchScan } from "./scan-match";
import { defaultQuantity } from "./transfer-draft";

const other = { ...piece, piece_id: "p2", piece_code: "OT-338" };
const bulk = { ...piece, piece_id: null, piece_code: null, available: "20.500000" };

test("an exact piece or lot code matches regardless of case, a substring does not", () => {
  expect(matchScan("ot-337", [piece, other])).toEqual({ status: "one", choice: piece });
  expect(matchScan("OT-33", [piece, other])).toEqual({ status: "unknown" });
  expect(matchScan("OT-337", [])).toEqual({ status: "unknown" });
});

test("a lot code that covers several pieces is ambiguous and asks for an explicit choice", () => {
  expect(matchScan("L-337", [piece, other])).toEqual({
    status: "ambiguous",
    choices: [piece, other],
  });
});

test("a piece goes whole and a lot starts at what is available, without trailing zeros", () => {
  expect(defaultQuantity(piece)).toBe("1");
  expect(defaultQuantity(bulk)).toBe("20.5");
  expect(defaultQuantity({ ...bulk, available: "100.000000" })).toBe("100");
  expect(defaultQuantity({ ...bulk, available: "100" })).toBe("100");
  expect(defaultQuantity({ ...bulk, available: "0.000000" })).toBe("");
});
