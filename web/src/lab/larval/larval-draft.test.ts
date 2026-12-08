import { describe, expect, test } from "vitest";
import { draftErrors, EMPTY_DRAFT, toWriteRequest } from "./larval-draft";
import type { LarvalDraft } from "./larval-draft";

const VALID: LarvalDraft = {
  quadrant: "00000000-0000-4000-8000-0000000000d1",
  surveyedOn: "2026-11-20",
  species: "aedes_aegypti",
  housesInspected: "50",
  housesPositive: "5",
  containersInspected: "80",
  containersPositive: "8",
  totalPupae: "12",
  housesPositivePupae: "3",
};

describe("larval survey capture rules", () => {
  test("a complete draft has no errors and becomes the API request with numbers", () => {
    expect(draftErrors(VALID)).toEqual({});
    expect(toWriteRequest(VALID, "op08-historical-v1")).toEqual({
      quadrant: VALID.quadrant,
      surveyed_on: "2026-11-20",
      species: "aedes_aegypti",
      protocol: "op08-historical-v1",
      houses_inspected: 50,
      houses_positive: 5,
      containers_inspected: 80,
      containers_positive: 8,
      total_pupae: 12,
      houses_positive_pupae: 3,
    });
  });

  test("an empty draft asks for every field", () => {
    const errors = draftErrors(EMPTY_DRAFT);
    expect(Object.keys(errors)).toHaveLength(Object.keys(EMPTY_DRAFT).length);
  });

  test.each([["-1"], ["1.5"], ["1e3"], [" "], ["abc"]])("%s is not a whole count", (value) => {
    expect(draftErrors({ ...VALID, housesInspected: value }).housesInspected).toBe(
      "larval.form.wholeNumber",
    );
  });

  test("positives cannot exceed what was inspected and pupae cannot be fewer than positive houses", () => {
    const errors = draftErrors({
      ...VALID,
      housesPositive: "51",
      containersPositive: "81",
      housesPositivePupae: "13",
      totalPupae: "2",
    });
    expect(errors.housesPositive).toBe("larval.form.exceedsInspected");
    expect(errors.containersPositive).toBe("larval.form.exceedsInspected");
    expect(errors.totalPupae).toBe("larval.form.pupaeBelowHouses");
  });

  test("a relation is not judged while one of its counts is not a number", () => {
    const errors = draftErrors({ ...VALID, housesInspected: "", housesPositive: "5" });
    expect(errors.housesInspected).toBe("larval.form.wholeNumber");
    expect(errors.housesPositive).toBeUndefined();
  });
});
