import type { Page, Route } from "@playwright/test";
import type { Schemas } from "@wolbachia/api-client";
import { makeMe } from "../src/test/fake-api";
import { mockApi } from "./fixtures/mock-api";

export const WEEK = "2026-11-09";
export const CLOCK = `${WEEK}T18:00:00Z`;
export const QUADRANT_ID = "15800000-0000-4000-8000-000000000001";
export const COURIER_ID = "15800000-0000-4000-8000-000000000002";
export const DESTINATION_ID = "15800000-0000-4000-8000-000000000003";
const CONCURRENT_OWNER_ID = "15800000-0000-4000-8000-000000000004";
const CENTER_ID = "15800000-0000-4000-8000-000000000005";
const BLOCK_ID = "15800000-0000-4000-8000-000000000006";
export const IMPORT_ID = "15800000-0000-4000-8000-000000000007";
export const UPLOAD_ID = "15800000-0000-4000-8000-000000000008";
export const TASK_ID = "15800000-0000-4000-8000-000000000009";
const SECOND_TASK_ID = "15800000-0000-4000-8000-000000000010";
const TARGET = 40;
export const QUADRANT_CODE = "Q-158";
export const BLOCK_CODE = "MZ-158";
export const PROTOCOL = "Protocol 158 / weekly surveillance";

const pageOf = <T>(results: T[]) => ({
  results,
  count: results.length,
  next: null,
  previous: null,
});

interface Command {
  path: string;
  body: unknown;
}
interface JourneyState {
  commands: Command[];
  assignment: Schemas["Assignment"];
  tasks: Schemas["Task"][];
  revision: number;
  isRiskApplied: boolean;
  hasConflict: boolean;
}

function task(id: string, pointCode: string): Schemas["Task"] {
  return {
    id,
    code: `${pointCode}:check:${WEEK}`,
    point: id,
    organization_id: "15800000-0000-4000-8000-000000000011",
    center_id: CENTER_ID,
    quadrant_id: QUADRANT_ID,
    action: "check",
    date: WEEK,
    courier: COURIER_ID,
    revision: 1,
    load: 2,
    target: TARGET,
    category: "high",
    source: "official_import",
    origin: IMPORT_ID,
    protocol: PROTOCOL,
    is_completed: false,
    blockers: [],
  };
}

function initialState(): JourneyState {
  return {
    commands: [],
    revision: 4,
    isRiskApplied: false,
    hasConflict: false,
    assignment: {
      quadrant: QUADRANT_ID,
      code: QUADRANT_CODE,
      center_id: CENTER_ID,
      courier: COURIER_ID,
      revision: 1,
      assignment_version: QUADRANT_ID,
      load: 2,
      target: TARGET,
      blockers: [],
    },
    tasks: [task(TASK_ID, "OV-158-A"), task(SECOND_TASK_ID, "OV-158-B")],
  };
}

const COURIERS: Schemas["UserLookup"][] = [
  { id: COURIER_ID, display_name: "Courier Ada", is_courier: true },
  { id: DESTINATION_ID, display_name: "Courier Beto", is_courier: true },
  { id: CONCURRENT_OWNER_ID, display_name: "Courier Cora", is_courier: true },
];
const PREVIEW: Schemas["Import"] = {
  id: IMPORT_ID,
  file_hash: "synthetic-risk-file",
  source: "official_import",
  week_start: WEEK,
  revision: 1,
  applied_at: null,
  created_by: COURIER_ID,
  created_by_name: "Synthetic planner",
  created_at: CLOCK,
  errors: [],
  preview_rows: [{ block_code: BLOCK_CODE, category: "high", protocol: PROTOCOL }],
};

/** A synthetic concurrent writer moves one task; the remaining task needs an explicit retry. */
export async function mockSchedulingJourney(page: Page) {
  const state = initialState();
  await mockApi(page, {
    me: makeMe({
      permissions: [
        "schedule.read",
        "schedule.manage",
        "risk_import.read",
        "risk_import.apply",
        "quadrant.read",
        "user.lookup",
      ],
      scope: { centers: { mode: "all", ids: [] }, quadrants: { mode: "all", ids: [] } },
    }),
  });
  await page.route("**/api/v1/lookups/**", replyLookup);
  await page.route("**/api/v1/centers/**", (route) => route.fulfill({ json: pageOf([]) }));
  await page.route("**/api/v1/quadrant-assignments/**", (route) => replyAssignment(route, state));
  await page.route("**/api/v1/schedule/**", (route) => replySchedule(route, state));
  await page.route("**/api/v1/risk-categories/**", (route) => replyRisk(route, state));
  await page.route("**/api/v1/risk-category-import-uploads/", replyUpload);
  await page.route("**/api/v1/risk-category-imports/**", (route) => replyImport(route, state));
  return { commands: state.commands };
}

function replyLookup(route: Route) {
  const path = new URL(route.request().url()).pathname;
  if (path.endsWith("/users/")) return route.fulfill({ json: pageOf(COURIERS) });
  if (path.endsWith("/quadrants/"))
    return route.fulfill({
      json: pageOf([
        {
          id: QUADRANT_ID,
          code: QUADRANT_CODE,
          center: CENTER_ID,
          current_version: null,
        } satisfies Schemas["QuadrantLookup"],
      ]),
    });
  if (path.endsWith("/blocks/"))
    return route.fulfill({
      json: pageOf([
        { id: BLOCK_ID, code: BLOCK_CODE, quadrant: QUADRANT_ID } satisfies Schemas["BlockLookup"],
      ]),
    });
  return route.fulfill({ json: pageOf([]) });
}

function recordCommand(route: Route, state: JourneyState) {
  const command = {
    path: new URL(route.request().url()).pathname,
    body: route.request().postDataJSON() as unknown,
  };
  state.commands.push(command);
  return command;
}

function replyAssignment(route: Route, state: JourneyState) {
  if (route.request().method() === "GET")
    return route.fulfill({ json: pageOf([state.assignment]) });
  const command = recordCommand(route, state);
  const body = command.body as Schemas["AssignmentRequestRequest"];
  state.assignment = { ...state.assignment, courier: body.courier_id, revision: 2 };
  const result: Schemas["AssignmentResult"] = {
    id: QUADRANT_ID,
    quadrant: QUADRANT_ID,
    courier: body.courier_id,
    revision: 2,
    schedule_revision: state.revision,
    valid_from: CLOCK,
  };
  return route.fulfill({ json: result });
}

function replySchedule(route: Route, state: JourneyState) {
  if (route.request().method() === "POST") return reassign(route, state);
  const query = new URL(route.request().url()).searchParams;
  const dayTasks = state.tasks.filter((row) => !query.get("day") || row.date === query.get("day"));
  const rows = dayTasks.filter(
    (row) =>
      (!query.get("courier") || row.courier === query.get("courier")) &&
      (!query.get("code") || row.code === query.get("code")) &&
      (!query.get("quadrant") || row.quadrant_id === query.get("quadrant")),
  );
  const result: Schemas["SchedulePage"] = {
    ...pageOf(rows),
    revision: state.revision,
    target: TARGET,
    load: COURIERS.map(({ id }) => ({
      courier: id,
      load: dayTasks.filter((row) => row.courier === id && !row.is_completed).length,
    })),
  };
  return route.fulfill({ json: result });
}

function reassign(route: Route, state: JourneyState) {
  const command = recordCommand(route, state);
  const body = command.body as Schemas["ReassignRequestRequest"];
  state.revision += 1;
  if (!state.hasConflict) {
    state.hasConflict = true;
    state.tasks = state.tasks.map((row) =>
      row.id === SECOND_TASK_ID ? { ...row, courier: CONCURRENT_OWNER_ID, revision: 2 } : row,
    );
    return route.fulfill({
      status: 409,
      json: { code: "stale_revision", detail: "Synthetic concurrent reassignment." },
    });
  }
  state.tasks = state.tasks.map((row) =>
    body.task_ids.includes(row.id)
      ? { ...row, courier: body.courier, revision: row.revision + 1 }
      : row,
  );
  return route.fulfill({
    json: {
      revision: state.revision,
      owners: state.tasks
        .filter((row) => body.task_ids.includes(row.id))
        .map((row) => ({ task: row.id, courier: body.courier, revision: row.revision })),
    } satisfies Schemas["ReassignResult"],
  });
}

function replyRisk(route: Route, state: JourneyState) {
  const row: Schemas["Risk"] = {
    id: BLOCK_ID,
    block: BLOCK_ID,
    code: BLOCK_CODE,
    week_start: WEEK,
    category: state.isRiskApplied ? "high" : "low",
    source: state.isRiskApplied ? "official_import" : "company_rule",
    origin: IMPORT_ID,
    protocol: state.isRiskApplied ? PROTOCOL : "Baseline rule",
    revision: state.isRiskApplied ? 2 : 1,
    created_by: COURIER_ID,
    created_by_name: "Synthetic planner",
    created_at: CLOCK,
  };
  return route.fulfill({ json: pageOf([row]) });
}

function replyUpload(route: Route) {
  const result: Schemas["UploadResponse"] = {
    upload_id: UPLOAD_ID,
    sha256: "synthetic-risk-file",
    size: 84,
  };
  return route.fulfill({ status: 201, json: result });
}

function replyImport(route: Route, state: JourneyState) {
  const command = recordCommand(route, state);
  if (!command.path.endsWith("/apply/")) return route.fulfill({ status: 201, json: PREVIEW });
  state.isRiskApplied = true;
  const result: Schemas["Application"] = {
    id: IMPORT_ID,
    risk_import: IMPORT_ID,
    applied_at: CLOCK,
    applied_by: COURIER_ID,
  };
  return route.fulfill({ json: result });
}
