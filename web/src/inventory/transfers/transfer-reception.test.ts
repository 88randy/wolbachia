import { expect, test } from "vitest";
import {
  appendScan,
  hasUnknownWithoutNote,
  missingLines,
  newReceptionDraft,
  receivedUnits,
  receptionBody,
  setUnknownNote,
  setUnknownPhoto,
  startCorrection,
} from "./transfer-reception";
import type { ReceptionDraft } from "./transfer-reception";
import {
  transfer,
  transferLine,
  TRANSFER_LINE_ID,
  TRANSFER_PIECE_ID,
  TRANSFER_SIGNATURE_ID,
} from "./transfer-fixtures";
const emptyDraft = (): ReceptionDraft => newReceptionDraft();

test.each([
  { expected: "1", scanned: ["0.1", "0.2"], missing: "0.7", units: 300000n },
  {
    expected: "99999999999999.999999",
    scanned: ["99999999999999.999998"],
    missing: "0.000001",
    units: 99999999999999999998n,
  },
])(
  "missing $missing is calculated exactly and retains only its line's photo",
  ({ expected, scanned, missing, units }) => {
    const record = transfer({ lines: [transferLine({ quantity: expected })] });
    let draft = emptyDraft();
    for (const quantity of scanned)
      draft = appendScan(record, draft, {
        code: "L-001",
        lineId: TRANSFER_LINE_ID,
        quantity,
      }).draft;
    expect(receivedUnits(draft, TRANSFER_LINE_ID)).toBe(units);
    expect(missingLines(record, draft)).toEqual([
      { line_id: TRANSFER_LINE_ID, quantity: missing, evidence_ids: [] },
    ]);
    draft = {
      ...draft,
      photos: { [TRANSFER_LINE_ID]: TRANSFER_SIGNATURE_ID, unrelated: "unrelated-photo" },
    };
    expect(missingLines(record, draft)).toEqual([
      { line_id: TRANSFER_LINE_ID, quantity: missing, evidence_ids: [TRANSFER_SIGNATURE_ID] },
    ]);
  },
);

test("scanning an indivisible piece twice announces duplicate without crediting a second piece", () => {
  const record = transfer({ lines: [transferLine({ piece_id: TRANSFER_PIECE_ID })] });
  const first = appendScan(record, emptyDraft(), {
    code: "OT-001",
    lineId: TRANSFER_LINE_ID,
    quantity: "1",
  });
  expect(first.result).toBe("accepted");
  const duplicate = appendScan(record, first.draft, {
    code: "OT-001",
    lineId: TRANSFER_LINE_ID,
    quantity: "1",
  });
  expect(duplicate.result).toBe("duplicate");
  expect(duplicate.draft).toBe(first.draft);
  expect(missingLines(record, duplicate.draft)).toEqual([]);
});

test("unknown scanned literals remain unidentified extras and never credit expected stock", () => {
  const record = transfer();
  const observed = appendScan(record, emptyDraft(), {
    code: "  foreign-physical-label  ",
    quantity: "1",
  });
  expect(observed.result).toBe("extra");
  expect(observed.draft.scanned).toHaveLength(1);
  expect(observed.draft.scanned[0]?.scan_id).toMatch(/^[\da-f-]{36}$/i);
  expect(observed.draft.scanned).toMatchObject([
    {
      kind: "unidentified_extra",
      unidentified_code: "foreign-physical-label",
      quantity: "1",
    },
  ]);
  expect(missingLines(record, observed.draft)).toEqual([
    { line_id: TRANSFER_LINE_ID, quantity: "1", evidence_ids: [] },
  ]);
});

test("an unknown label corrected by scanning the right one links to that line and needs no note", () => {
  const record = transfer();
  const unknown = appendScan(record, emptyDraft(), { code: "wrong-label", quantity: "1" }).draft;
  const scanId = unknown.scanned[0]?.scan_id ?? "";
  expect(hasUnknownWithoutNote(unknown)).toBe(true);
  const fixed = appendScan(record, startCorrection(unknown, scanId), {
    code: "L-001",
    lineId: TRANSFER_LINE_ID,
    quantity: "1",
  });
  expect(fixed.result).toBe("accepted");
  expect(fixed.draft.correcting).toBe("");
  expect(fixed.draft.scanned).toMatchObject([
    { kind: "unidentified_extra", scan_id: scanId, replaced_by_line_id: TRANSFER_LINE_ID },
    { kind: "expected", line_id: TRANSFER_LINE_ID },
  ]);
  expect(hasUnknownWithoutNote(fixed.draft)).toBe(false);
  expect(missingLines(record, fixed.draft)).toEqual([]);
});

test("a rejected right label keeps the correction open", () => {
  const record = transfer({ lines: [transferLine({ piece_id: TRANSFER_PIECE_ID })] });
  const input = { code: "OT-001", lineId: TRANSFER_LINE_ID, quantity: "1" };
  const first = appendScan(record, emptyDraft(), input);
  const unknown = appendScan(record, first.draft, { code: "wrong", quantity: "1" }).draft;
  const scanId = unknown.scanned[1]?.scan_id ?? "";
  const duplicate = appendScan(record, startCorrection(unknown, scanId), input);
  expect(duplicate.result).toBe("duplicate");
  expect(duplicate.draft.correcting).toBe(scanId);
});

test("an unknown label kept as an observation sends its trimmed note and photo ids", () => {
  const record = transfer();
  let draft = appendScan(record, emptyDraft(), { code: "wrong-label", quantity: "1" }).draft;
  const scanId = draft.scanned[0]?.scan_id ?? "";
  draft = setUnknownNote(draft, scanId, "  seen on the lid  ");
  draft = setUnknownPhoto(draft, scanId, TRANSFER_SIGNATURE_ID);
  expect(hasUnknownWithoutNote(draft)).toBe(false);
  const body = receptionBody(record, { ...draft, signature: "signature-id" });
  expect(body.scanned).toMatchObject([
    { note: "seen on the lid", evidence_ids: [TRANSFER_SIGNATURE_ID] },
  ]);
  expect(body.evidence_ids).toEqual([TRANSFER_SIGNATURE_ID]);
  expect(body.condition_readings).toBeUndefined();
  const blank = setUnknownNote(draft, scanId, "   ");
  expect(hasUnknownWithoutNote(blank)).toBe(true);
  expect(receptionBody(record, blank).scanned[0]).not.toHaveProperty("note");
});

test("an observation note is capped at 500 characters", () => {
  const draft = appendScan(transfer(), emptyDraft(), { code: "x", quantity: "1" }).draft;
  const noted = setUnknownNote(draft, draft.scanned[0]?.scan_id ?? "", "a".repeat(600));
  expect(noted.scanned[0]).toMatchObject({ note: "a".repeat(500) });
});

test.each([
  { piece: null, quantity: "1.000001" },
  { piece: TRANSFER_PIECE_ID, quantity: "0.5" },
  { piece: null, quantity: "0.0000001" },
  { piece: null, quantity: "0" },
])(
  "invalid or excess quantity $quantity cannot alter manifest reception",
  ({ piece, quantity }) => {
    const record = transfer({ lines: [transferLine({ piece_id: piece })] });
    const draft = emptyDraft();
    expect(
      appendScan(record, draft, { code: "L-001", lineId: TRANSFER_LINE_ID, quantity }),
    ).toEqual({
      draft,
      result: "invalid",
    });
  },
);
