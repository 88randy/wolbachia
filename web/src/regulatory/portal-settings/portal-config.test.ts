import { ApiError } from "@wolbachia/api-client";
import { describe, expect, test } from "vitest";
import { fieldProblems, isConflict, toBody, toDraft } from "./portal-config";
import { CONFIG } from "./portal-fixtures";

const envelope = (status: number, code: string, fields?: Record<string, { code: string }[]>) =>
  new ApiError(status, {
    code,
    detail: "",
    ...(fields === undefined
      ? {}
      : {
          fields: Object.fromEntries(
            Object.entries(fields).map(([name, list]) => [
              name,
              list.map((item) => ({ code: item.code, params: { min: 2 } })),
            ]),
          ),
        }),
  });

describe("portal configuration payload", () => {
  test("an untouched form sends every field, nulls for the unused ones, and the loaded revision", () => {
    expect(toBody(toDraft(CONFIG), CONFIG.revision)).toEqual({
      enabled: true,
      indicators: ["releases_total", "releases_by_week", "coverage"],
      suppression_mode: "threshold",
      min_cell: 10,
      exclude_open_blind_counts: true,
      totals_period: "all_time",
      totals_weeks: null,
      totals_from: null,
      totals_to: null,
      trends_weeks: null,
      coverage_period: "all_time",
      coverage_weeks: null,
      coverage_from: null,
      coverage_to: null,
      downloads: [{ report: "releases_by_week", formats: ["csv"], audience: "public" }],
      show_everything_ack: false,
      expected_revision: 3,
    });
  });

  test("a window sends only the fields of its kind; the others travel as null", () => {
    const draft = toDraft(CONFIG);
    const body = toBody(
      {
        ...draft,
        totals: { kind: "last_weeks", weeks: "4", from: "2026-01-01", to: "2026-02-01" },
        coverage: { kind: "date_range", weeks: "8", from: "2026-01-01", to: "2026-02-01" },
        trendsWeeks: "12",
      },
      3,
    );
    expect(body).toMatchObject({
      totals_period: "last_weeks",
      totals_weeks: 4,
      totals_from: null,
      totals_to: null,
      coverage_period: "date_range",
      coverage_weeks: null,
      coverage_from: "2026-01-01",
      coverage_to: "2026-02-01",
      trends_weeks: 12,
    });
  });

  test("show everything sends no k and the acknowledgment; threshold never sends it", () => {
    const draft = toDraft(CONFIG);
    expect(toBody({ ...draft, mode: "none", ack: true }, 3)).toMatchObject({
      suppression_mode: "none",
      min_cell: null,
      show_everything_ack: true,
    });
    expect(toBody({ ...draft, mode: "threshold", ack: true }, 3)).toMatchObject({
      min_cell: 10,
      show_everything_ack: false,
    });
  });

  test("a report whose indicator is off, or with no format, is not offered", () => {
    const draft = toDraft(CONFIG);
    const body = toBody(
      {
        ...draft,
        indicators: ["releases_total"],
        downloads: {
          coverage: { formats: [], audience: "public" },
          releases_by_week: { formats: ["csv"], audience: "public" },
        },
      },
      3,
    );
    expect(body.downloads).toEqual([]);
  });
});

describe("coded errors of a save", () => {
  test.each([
    ["min_cell", "portal_min_cell_invalid", "regulatory.portal.error.minCell"],
    ["show_everything_ack", "portal_show_everything_ack_required", "regulatory.portal.error.ack"],
    ["totals_period", "portal_period_invalid", "regulatory.portal.error.period"],
    ["coverage_weeks", "portal_period_invalid", "regulatory.portal.error.weeks"],
    [
      "downloads",
      "portal_download_indicator_disabled",
      "regulatory.portal.error.downloadIndicator",
    ],
  ])("field %s with %s maps to %s", (field, code, key) => {
    const problems = fieldProblems(envelope(400, "validation_error", { [field]: [{ code }] }));
    expect(problems).toEqual({ [field]: { key, params: { min: 2 } } });
  });

  test("a stale revision is a conflict, not a field problem", () => {
    const error = envelope(409, "portal_configuration_conflict");
    expect(isConflict(error)).toBe(true);
    expect(fieldProblems(error)).toEqual({});
    expect(isConflict(envelope(409, "something_else"))).toBe(false);
  });
});
