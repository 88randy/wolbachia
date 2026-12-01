import { expect, test } from "vitest";
import { readTableState } from "../../data-table/table-state";
import { pinToday } from "../../test/pin-today";
import { PREVALENCE_SAMPLES_TABLE, prevalenceSamplesQuery } from "./prevalence-samples-query";

pinToday();

test("source links keep the clipped dates and area while paging and ordering on the server", () => {
  const { state } = readTableState(
    {
      dashboard: "prevalence",
      date_from: "2026-11-03",
      date_to: "2026-11-08",
      center: "center-one",
      quadrant: "quadrant-one",
      cohort_status: "positive",
      page: "2",
      ordering: "-device_time",
    },
    PREVALENCE_SAMPLES_TABLE,
  );
  expect(prevalenceSamplesQuery(state)).toEqual({
    dashboard: "prevalence",
    date_from: "2026-11-03",
    date_to: "2026-11-08",
    center: "center-one",
    quadrant: "quadrant-one",
    cohort_status: "positive",
    page: 2,
    page_size: 25,
    ordering: "-device_time",
  });
});

test("the default valid cohort hides voided samples and never mixes incompatible ordinary-list flags", () => {
  const { state } = readTableState(
    { pending_result: "true", include_voided: "true", cohort_status: "unrecognized" },
    PREVALENCE_SAMPLES_TABLE,
  );
  expect(prevalenceSamplesQuery(state)).toEqual({
    dashboard: "prevalence",
    cohort_status: "valid",
    page: 1,
    page_size: 25,
  });
  const voided = readTableState({ cohort_status: "voided" }, PREVALENCE_SAMPLES_TABLE).state;
  expect(prevalenceSamplesQuery(voided).cohort_status).toBe("voided");
});
