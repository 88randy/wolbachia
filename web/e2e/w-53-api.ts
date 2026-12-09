import type { Page, Route } from "@playwright/test";
import type { Schemas } from "@wolbachia/api-client";
import { makeMe } from "../src/test/fake-api";
import { mockApi } from "./fixtures/mock-api";

export const CLOCK = "2026-11-09T12:00:00Z";
export const WEEK = "2026-W46";
export const BLOCK_ID = "53000000-0000-4000-8000-000000000001";
export const BLOCK_CODE = "0123";
export const POINT_ID = "53000000-0000-4000-8000-000000000002";
export const POINT_CODE = "OV-010";
export const READING_ID = "53000000-0000-4000-8000-000000000003";
export const BAG_CODE = "B-4471";
export const LAB_COUNT = 512;
const BAG_ID = "53000000-0000-4000-8000-000000000004";
export const QUADRANT_ID = "53000000-0000-4000-8000-000000000005";
export const CENTER_ID = "53000000-0000-4000-8000-000000000007";
const COUNT_ID = "53000000-0000-4000-8000-000000000006";

const pageOf = <T>(results: T[]) => ({
  count: results.length,
  next: null,
  previous: null,
  results,
});
const totals = {
  counted: 1,
  positive: 1,
  eggs: LAB_COUNT,
  excluded: 0,
  missing_count: 0,
  eggs_per_counted: { value: LAB_COUNT, numerator: LAB_COUNT, denominator: 1, reason: null },
  link_filters: { week: WEEK },
};

const DASHBOARD: Schemas["W53Dashboard"] = {
  cutoff: CLOCK,
  week: WEEK,
  partial_week: true,
  hidden_by_qa_count: 0,
  bands: [],
  previous_bands: [],
  totals,
  previous_totals: {
    ...totals,
    eggs: 500,
    eggs_per_counted: { value: 500, numerator: 500, denominator: 1, reason: null },
    link_filters: { week: "2026-W45" },
  },
  blocks: pageOf([
    {
      ...totals,
      block_id: BLOCK_ID,
      block_code: BLOCK_CODE,
      quadrant_id: QUADRANT_ID,
      quadrant_code: "C-07",
      link_filters: { week: WEEK },
    },
  ]),
  trend: [
    {
      ...totals,
      counted: 0,
      positive: 0,
      eggs: 0,
      eggs_per_counted: { value: null, numerator: 0, denominator: 0, reason: "zero_denominator" },
      week: "2026-W45",
      partial_week: false,
      readings: 0,
      link_filters: { week: "2026-W45" },
    },
    { ...totals, week: WEEK, partial_week: true, readings: 1 },
  ],
  breakdown: {
    group_by: "quadrant",
    ...pageOf([
      {
        ...totals,
        group_id: QUADRANT_ID,
        group_code: "C-07",
        link_filters: { week: WEEK, quadrant: QUADRANT_ID },
      },
    ]),
  },
};
const BLOCK: Schemas["Block"] = {
  id: BLOCK_ID,
  code: BLOCK_CODE,
  quadrant: QUADRANT_ID,
  current_version: null,
  created_by: null,
  created_at: CLOCK,
};
const POINT: Schemas["SamplingPoint"] = {
  id: POINT_ID,
  code: POINT_CODE,
  block: BLOCK_ID,
  block_code: BLOCK_CODE,
  current_version: null,
  created_by: null,
  created_at: CLOCK,
};
const READING: Schemas["Reading"] = {
  id: READING_ID,
  code: READING_ID,
  ovitrap: POINT_ID,
  point_version: POINT_ID,
  finding: POINT_ID,
  finding_code: "eggs",
  finding_label: { "es-MX": "Con huevos", en: "With eggs" },
  incident_link: null,
  other_text: "",
  paddle_present: true,
  has_eggs: true,
  temperature_c: 29,
  humidity_pct: 68,
  paddle_type: null,
  is_lagged: false,
  is_index_excluded: false,
  index_exclusion_reason: "",
  is_countable: true,
  lab_receipt: null,
  epi_week: WEEK,
  bag_id: BAG_ID,
  bag_code: BAG_CODE,
  evaluated_rules: {},
  rule_version_ids: {},
  event_id: READING_ID,
  device_time: CLOCK,
  server_received_at: CLOCK,
  rules_version: "synthetic-rules",
  catalog_version: "synthetic-catalog",
  manual_capture: false,
  gps: null,
  status: "active",
  voided_at: null,
  void_reason: "",
  void_reason_code: "",
  created_by: null,
  created_at: CLOCK,
};
const COUNT: Schemas["LabCount"] = {
  id: COUNT_ID,
  bag_id: BAG_ID,
  bag_code: BAG_CODE,
  value: LAB_COUNT,
  ordinal: 2,
  viable_eggs: null,
  total_examined: null,
  viability_percent: null,
  viability_reason: "",
  method_version: null,
  method: null,
  verification_id: null,
  rules: {},
  source_proof: {},
  created_at: CLOCK,
  created_by: COUNT_ID,
  voided: false,
  expected_revision: 1,
  is_current: true,
};
const ORIGINAL_COUNT: Schemas["LabCount"] = {
  ...COUNT,
  id: "53000000-0000-4000-8000-000000000008",
  value: 530,
  ordinal: 1,
  is_current: false,
};

function matchesFilters(url: URL, filters: Record<string, string>): boolean {
  return Object.entries(filters).every(([key, value]) => url.searchParams.get(key) === value);
}

function replyDrilldown(route: Route, url: URL) {
  if (url.pathname === "/api/v1/blocks/") {
    return route.fulfill({
      json: pageOf(url.searchParams.get("code") === BLOCK_CODE ? [BLOCK] : []),
    });
  }
  if (url.pathname === "/api/v1/sampling-points/") {
    const hasBlock = url.searchParams.get("block") === BLOCK_ID;
    const code = url.searchParams.get("code");
    return route.fulfill({
      json: pageOf(hasBlock && [null, POINT_CODE].includes(code) ? [POINT] : []),
    });
  }
  if (url.pathname === "/api/v1/readings/") {
    const matches = matchesFilters(url, { point: POINT_ID, week: WEEK });
    return route.fulfill({ json: pageOf(matches ? [READING] : []) });
  }
  if (url.pathname === "/api/v1/egg-counts/") {
    const matches = matchesFilters(url, { code: BAG_CODE, week: WEEK, point: POINT_ID });
    return route.fulfill({ json: pageOf(matches ? [ORIGINAL_COUNT, COUNT] : []) });
  }
  return route.fallback();
}

/** Synthetic R8 records: request filters must survive every route before a row is returned. */
export async function mockEntomologyJourney(page: Page) {
  const scope = { mode: "all" as const, ids: [] };
  await mockApi(page, {
    me: makeMe({
      permissions: ["analytics.entomology.read", "reading.read", "egg_count.read", "quadrant.read"],
      scope: { centers: scope, quadrants: scope },
    }),
  });
  await page.route("**/api/v1/**", (route) => {
    const url = new URL(route.request().url());
    if (url.pathname === "/api/v1/dashboards/entomology/")
      return route.fulfill({ json: DASHBOARD });
    if (["/api/v1/centers/", "/api/v1/lookups/quadrants/"].includes(url.pathname))
      return route.fulfill({ json: pageOf([]) });
    return replyDrilldown(route, url);
  });
}
