import type { Page } from "@playwright/test";
import { makeMe } from "../src/test/fake-api";
import { LANGUAGES, rememberPreferences, THEMES } from "./fixtures/a11y";
import { mockApi } from "./fixtures/mock-api";
import { test } from "./fixtures/test";

/**
 * Screenshots of W42 (larval surveys) and W80 (frozen figures) in both themes at 1440 and 1024
 * px, for the homologation checklist. Not a test: it only runs on request
 * (`SCREENSHOT_DIR=<folder> npm run e2e -w @wolbachia/web -- screens-larval-snapshots`).
 */
const DIR = process.env["SCREENSHOT_DIR"];
test.skip(DIR === undefined || DIR === "", "only on request");

const WIDTHS = [1440, 1024] as const;
const HEIGHT = 900;
const CENTER = "57000000-0000-4000-8000-0000000000c1";
const USER = "57000000-0000-4000-8000-0000000000e1";
const QUADRANT = "57000000-0000-4000-8000-0000000000d1";
const PERMISSIONS = [
  "larval_survey.read",
  "larval_survey.create",
  "larval_survey.void",
  "larval_module.enable",
  "analytics.snapshot.read",
  "analytics.snapshot.freeze",
  "center.read",
  "quadrant.read",
];

const pageOf = <T>(results: T[]) => ({
  count: results.length,
  next: null,
  previous: null,
  results,
});

interface Figure {
  metric: string;
  value: number | null;
  reason: string | null;
  unit: string;
}

function calculation({ metric, value, reason, unit }: Figure) {
  return {
    metric,
    numerator: 5,
    denominator: 50,
    value,
    unit,
    protocol: "op08-historical-v1",
    reason,
    band: { status: "not_applicable", code: null, protocol: null },
  };
}

function survey(index: number, patch: Record<string, unknown> = {}) {
  return {
    id: `57000000-0000-4000-8000-00000000010${String(index)}`,
    code: `LS-0000${String(index)}`,
    center_id: CENTER,
    quadrant_id: QUADRANT,
    surveyed_on: `2026-11-${String(20 - index).padStart(2, "0")}`,
    species: index % 2 === 0 ? "aedes_albopictus" : "aedes_aegypti",
    protocol: "op08-historical-v1",
    houses_inspected: 50 + index,
    houses_positive: 5,
    containers_inspected: 80,
    containers_positive: 8,
    total_pupae: 12,
    houses_positive_pupae: 3,
    created_at: "2026-11-20T16:00:00Z",
    created_by: "57000000-0000-4000-8000-0000000000e1",
    is_voided: false,
    void_reason: null,
    calculations: [
      calculation({ metric: "ipp", value: 24, reason: null, unit: "pupae_per_100_houses" }),
      calculation({ metric: "icpp", value: 6, reason: null, unit: "percent" }),
      calculation({ metric: "icp", value: null, reason: "protocol_not_verified", unit: "percent" }),
      calculation({ metric: "irp", value: null, reason: "zero_denominator", unit: "percent" }),
      calculation({
        metric: "breteau",
        value: null,
        reason: "protocol_not_verified",
        unit: "percent",
      }),
    ],
    ...patch,
  };
}

const SURVEYS = [
  survey(1),
  survey(2),
  survey(3, { is_voided: true, void_reason: "Capturada dos veces por error" }),
];

function snapshot(index: number, patch: Record<string, unknown> = {}) {
  return {
    id: `57000000-0000-4000-8000-00000000020${String(index)}`,
    metric: "prevalence",
    center: CENTER,
    quadrant: null,
    epi_year: 2026,
    epi_week: 46,
    epi_convention: "iso",
    numerator: 5,
    denominator: 40,
    exclusions: { pending: 2 },
    value: 12.5,
    reason: "",
    protocol_version: "OP10-v1",
    partial: false,
    cutoff: "2026-11-17T18:00:00Z",
    revision: 1,
    created_by: "57000000-0000-4000-8000-0000000000e1",
    created_at: "2026-11-17T18:00:00Z",
    ...patch,
  };
}

const SNAPSHOTS = [
  snapshot(1, { revision: 2, value: 14, numerator: 6, partial: true }),
  snapshot(2),
  snapshot(3, { metric: "icp", value: null, reason: "protocol_not_verified", quadrant: QUADRANT }),
  snapshot(4, { metric: "ipp", epi_week: 45, value: 24, quadrant: QUADRANT }),
];

async function routeData(page: Page) {
  await mockApi(page, { me: makeMe({ permissions: PERMISSIONS }) });
  const json = (path: string, body: unknown) =>
    page.route(`**/api/v1/${path}`, (route) => route.fulfill({ json: body }));
  // Voided rows come only with "Incluir anulados": the default list has none.
  await page.route("**/api/v1/larval-surveys/**", (route) => {
    const withVoided = route.request().url().includes("include_voided=true");
    return route.fulfill({
      json: pageOf(withVoided ? SURVEYS : SURVEYS.filter((row) => !row.is_voided)),
    });
  });
  await json("larval-module/**", {
    enabled: true,
    adopted_metrics: ["ipp", "icpp", "icp"],
    since: null,
  });
  await json("larval-protocols/**", [
    { code: "op08-historical-v1", species: ["aedes_aegypti", "aedes_albopictus"], metrics: [] },
  ]);
  await json("metric-snapshots/**", pageOf(SNAPSHOTS));
  const center = { id: CENTER, code: "C-01", name: "Centro Norte" };
  const quadrant = { id: QUADRANT, code: "Q-101", name: "Q-101", center: CENTER };
  await page.route("**/api/v1/centers/**", (route) =>
    route.fulfill({
      json: route.request().url().includes(`/${CENTER}/`) ? center : pageOf([center]),
    }),
  );
  await page.route("**/api/v1/quadrants/**", (route) =>
    route.fulfill({
      json: route.request().url().includes(`/${QUADRANT}/`) ? quadrant : pageOf([quadrant]),
    }),
  );
  await page.route("**/api/v1/lookups/quadrants/**", (route) =>
    route.fulfill({
      json: route.request().url().includes(`/${QUADRANT}/`) ? quadrant : pageOf([quadrant]),
    }),
  );
  await json("lookups/users/**", { id: USER, username: "ana", display_name: "Ana Pérez" });
}

const SCREENS = [
  { file: "W42", path: "/lab/larval-surveys" },
  { file: "W42-peek", path: "/lab/larval-surveys?peek=LS-00001" },
  { file: "W42-voided", path: "/lab/larval-surveys?include_voided=true" },
  { file: "W80", path: "/dashboards/snapshots" },
  { file: "W80-peek", path: "/dashboards/snapshots?peek=57000000-0000-4000-8000-000000000201" },
] as const;

const CASES = THEMES.flatMap((theme) =>
  WIDTHS.flatMap((width) => SCREENS.map((screen) => ({ theme, width, screen }))),
);

for (const { theme, width, screen } of CASES) {
  test(`${screen.file}-${String(width)}-${theme}`, async ({ page }) => {
    await page.setViewportSize({ width, height: HEIGHT });
    await rememberPreferences(page, theme, LANGUAGES[0]);
    await routeData(page);
    await page.goto(screen.path);
    await page.getByRole("heading", { level: 1 }).first().waitFor();
    await page.waitForLoadState("networkidle");
    await page.screenshot({ path: `${DIR ?? ""}/${screen.file}-${String(width)}-${theme}.png` });
  });
}
