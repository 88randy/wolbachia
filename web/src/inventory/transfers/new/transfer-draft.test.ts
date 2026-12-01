import { expect, test } from "vitest";
import { preparationStock as choice } from "./preparation-fixtures";
import { choiceKey, draftBlockers, prepareBody } from "./transfer-draft";

const draft = {
  originId: "33700000-0000-4000-8000-000000000007",
  destinationId: "33700000-0000-4000-8000-000000000008",
  lines: [{ key: "row", choiceId: choiceKey(choice), quantity: "1.000000" }],
};
test("preparation preserves the exact selected piece, unit and decimal without directory metadata", () => {
  const stock = new Map([[choiceKey(choice), choice]]);
  expect(draftBlockers(draft, stock)).toEqual([]);
  expect(prepareBody("T-337", draft, stock).lines).toEqual([
    {
      lot_id: choice.lot_id,
      piece_id: choice.piece_id,
      unit_version_id: choice.unit_version_id,
      quantity: "1.000000",
    },
  ]);
});
test("preparation blocks indivisible pieces, reservations and server safety blockers", () => {
  const stock = new Map([[choiceKey(choice), choice]]);
  expect(
    draftBlockers({ ...draft, lines: [{ ...draft.lines[0]!, quantity: "0.5" }] }, stock),
  ).toContain("transfers.new.blocker.piece");
  expect(
    draftBlockers(draft, new Map([[choiceKey(choice), { ...choice, available: "0" }]])),
  ).toContain("transfers.new.blocker.tooMuch");
  expect(
    draftBlockers(
      draft,
      new Map([
        [
          choiceKey(choice),
          {
            ...choice,
            blocked_by: [{ code: "lot_expired", params: {} }],
          },
        ],
      ]),
    ),
  ).toContain("transfers.new.blocker.safety");
});
test("distinct exact units and pieces remain separate choices while repeated identities are rejected", () => {
  expect(choiceKey({ ...choice, piece_id: null })).not.toBe(choiceKey(choice));
  expect(choiceKey({ ...choice, unit_version_id: "different-unit" })).not.toBe(choiceKey(choice));
  expect(
    draftBlockers(
      { ...draft, lines: [...draft.lines, { ...draft.lines[0]!, key: "other" }] },
      new Map([[choiceKey(choice), choice]]),
    ),
  ).toContain("transfers.new.blocker.repeated");
});
