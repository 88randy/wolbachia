import type { Page, Route } from "@playwright/test";
import type { Schemas } from "@wolbachia/api-client";
import { makeMe } from "../src/test/fake-api";
import { mockApi } from "./fixtures/mock-api";

export const PREVALENCE_CLOCK = "2026-11-09T12:00:00Z";
export const PREVALENCE_CENTER = "54000000-0000-4000-8000-000000000007";
export const PREVALENCE_QUADRANT = "54000000-0000-4000-8000-000000000005";
export const SAMPLE_CODE = "WB-169-01";
const SAMPLE_ID = "54000000-0000-4000-8000-000000000001";
const SOURCE_START = "2026-11-02";
const SOURCE_END = "2026-11-08";
const EXCLUSIONS = {
  invalid: 1,
  disputed: 0,
  unreceived: 0,
  missing_result: 0,
  voided: 0,
  unapplied: 0,
};

const pageOf = <T>(results: T[]) => ({
  count: results.length,
  next: null,
  previous: null,
  results,
});

function sourceFilters(dateFrom: string, dateTo: string): Schemas["PrevalenceLinks"] {
  return {
    dashboard: "prevalence",
    date_from: dateFrom,
    date_to: dateTo,
    center: PREVALENCE_CENTER,
    quadrant: PREVALENCE_QUADRANT,
    cohort_status: "valid",
  };
}

function metric(
  figures: { value: number; positive: number; tested: number; lower: number; upper: number },
  dateFrom: string,
  dateTo: string,
): Schemas["PrevalenceMetric"] {
  const filters = sourceFilters(dateFrom, dateTo);
  return {
    value: figures.value,
    unit: "percent",
    numerator: figures.positive,
    denominator: figures.tested,
    n: figures.tested,
    reason: null,
    exclusions: EXCLUSIONS,
    bands: [],
    partial: dateTo === "2026-11-09",
    cutoff: PREVALENCE_CLOCK,
    link_filters: filters,
    numerator_link_filters: { ...filters, cohort_status: "positive" },
    confidence_interval: {
      method: "wilson",
      level: 0.95,
      lower: figures.lower,
      upper: figures.upper,
    },
    internal_target: { value: 80, unit: "percent", informational: true, version: "OP10-v1" },
  };
}

const SERIES: Schemas["PrevalencePeriod"][] = [
  {
    period: SOURCE_START,
    epi_week: "2026-W45",
    metric: metric(
      { value: 50, positive: 5, tested: 10, lower: 23.7, upper: 76.3 },
      SOURCE_START,
      SOURCE_END,
    ),
  },
  {
    period: "2026-11-09",
    epi_week: "2026-W46",
    metric: metric(
      { value: 30, positive: 3, tested: 10, lower: 10.8, upper: 60.3 },
      "2026-11-09",
      "2026-11-09",
    ),
  },
];

function dashboard(url: URL): Schemas["PrevalenceDashboard"] {
  const dateFrom = url.searchParams.get("date_from") ?? "2026-08-18";
  const dateTo = url.searchParams.get("date_to") ?? "2026-11-09";
  return {
    cutoff: PREVALENCE_CLOCK,
    filters: {
      date_from: dateFrom,
      date_to: dateTo,
      granularity: "week",
      center: PREVALENCE_CENTER,
      quadrant: PREVALENCE_QUADRANT,
    },
    metric: metric(
      { value: 40, positive: 8, tested: 20, lower: 21.9, upper: 61.3 },
      dateFrom,
      dateTo,
    ),
    series: SERIES,
  };
}

const METHOD: Schemas["LabMethodPin"] = {
  id: SAMPLE_ID,
  method_id: SAMPLE_ID,
  revision: 1,
  name: "Synthetic assay method",
  procedure: "Synthetic procedure",
  reference: "Synthetic method reference",
  effective_from: "2026-01-01T00:00:00Z",
  content_hash: "synthetic-method-content",
};
const ATTEMPT: Schemas["SampleAttempt"] = {
  id: SAMPLE_ID,
  command_id: SAMPLE_ID,
  revision: 1,
  status: "valid",
  result: "positive",
  method_version_id: SAMPLE_ID,
  method: METHOD,
  method_verification_id: SAMPLE_ID,
  repeat_of: null,
  author_id: SAMPLE_ID,
  created_at: "2026-11-05T12:00:00Z",
};
const SAMPLE: Schemas["SampleSnapshot"] = {
  id: SAMPLE_ID,
  code: SAMPLE_CODE,
  event_id: SAMPLE_ID,
  origin_snapshot: {},
  other_text: "",
  center_id: PREVALENCE_CENTER,
  quadrant_id: PREVALENCE_QUADRANT,
  reading_id: null,
  bag_code: null,
  lot_id: null,
  release_id: SAMPLE_ID,
  method_version_id: SAMPLE_ID,
  method: METHOD,
  location: null,
  source_provenance: {},
  device_time: "2026-11-04T12:00:00Z",
  server_received_at: "2026-11-04T12:05:00Z",
  collector_id: SAMPLE_ID,
  created_at: "2026-11-04T12:05:00Z",
  voided: false,
  voided_at: null,
  voided_by_name: null,
  void_reason_code: null,
  void_reason: null,
  receipt: {
    id: SAMPLE_ID,
    command_id: SAMPLE_ID,
    receiver_id: SAMPLE_ID,
    created_at: "2026-11-05T10:00:00Z",
  },
  attempts: [ATTEMPT],
  selected_valid_result: ATTEMPT,
  result_status: "positive",
  numerator_eligible: true,
  denominator_eligible: true,
};
const POSITIVE_SAMPLES = Array.from({ length: 5 }, (_, index) => ({
  ...SAMPLE,
  id: `54000000-0000-4000-8000-${String(index + 1).padStart(12, "0")}`,
  code: `WB-169-${String(index + 1).padStart(2, "0")}`,
}));

function sourceMatches(url: URL): boolean {
  const filters = { ...sourceFilters(SOURCE_START, SOURCE_END), cohort_status: "positive" };
  return Object.entries(filters).every(([key, value]) => url.searchParams.get(key) === value);
}

function replySource(route: Route, url: URL) {
  if (url.pathname === "/api/v1/wolbachia-samples/")
    return route.fulfill({ json: pageOf(sourceMatches(url) ? POSITIVE_SAMPLES : []) });
  if (url.pathname === `/api/v1/lookups/quadrants/${PREVALENCE_QUADRANT}/`)
    return route.fulfill({
      json: {
        id: PREVALENCE_QUADRANT,
        code: "C-07",
        center: PREVALENCE_CENTER,
        current_version: null,
      },
    });
  return route.fallback();
}

/** Synthetic source rows appear only when the dashboard's exact cohort reaches the list API. */
export async function mockPrevalenceJourney(page: Page) {
  const scope = { mode: "all" as const, ids: [] };
  await mockApi(page, {
    me: makeMe({
      permissions: ["analytics.wolbachia.read", "sample.read"],
      scope: { centers: scope, quadrants: scope },
    }),
  });
  await page.route("**/api/v1/**", (route) => {
    const url = new URL(route.request().url());
    if (url.pathname === "/api/v1/dashboards/prevalence/")
      return route.fulfill({ json: dashboard(url) });
    if (["/api/v1/centers/", "/api/v1/lookups/quadrants/"].includes(url.pathname))
      return route.fulfill({ json: pageOf([]) });
    return replySource(route, url);
  });
}
