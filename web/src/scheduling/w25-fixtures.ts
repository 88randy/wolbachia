import type { Schemas } from "@wolbachia/api-client";
import { createFakeApi, makeMe } from "../test/fake-api";

export const W25_CENTER = "00000000-0000-4000-8000-000000000001";
export const W25_QUADRANT = "00000000-0000-4000-8000-000000000002";
export const W25_FROM = "00000000-0000-4000-8000-000000000003";
export const W25_TO = "00000000-0000-4000-8000-000000000004";

export function assignment(overrides: Partial<Schemas["Assignment"]> = {}): Schemas["Assignment"] {
  return {
    quadrant: W25_QUADRANT,
    code: "Q-158",
    center_id: W25_CENTER,
    courier: W25_FROM,
    revision: 7,
    assignment_version: null,
    load: 12,
    target: 60,
    blockers: [],
    ...overrides,
  };
}

export function assignmentPage<T>(rows: T[], count = rows.length) {
  return { count, next: count > rows.length ? "?page=2" : null, previous: null, results: rows };
}

export function assignmentApi({ canManage = true, row = assignment() } = {}) {
  let currentRow = row;
  const me = makeMe({
    permissions: ["schedule.read", "user.lookup", ...(canManage ? ["schedule.manage"] : [])],
    scope: { centers: { mode: "all", ids: [] }, quadrants: { mode: "all", ids: [] } },
  });
  return createFakeApi({
    "GET /api/v1/me/": () => Response.json(me),
    "GET /api/v1/quadrant-assignments/": () => Response.json(assignmentPage([currentRow])),
    "GET /api/v1/schedule/": () =>
      Response.json({
        ...assignmentPage([]),
        revision: 20,
        target: 60,
        load: [{ courier: W25_FROM, load: 12 }],
      }),
    "GET /api/v1/lookups/users/": () =>
      Response.json(
        assignmentPage([
          { id: W25_FROM, display_name: "Courier One", is_courier: true },
          { id: W25_TO, display_name: "Courier Two", is_courier: true },
        ]),
      ),
    "PUT /api/v1/quadrant-assignments/": (request) => {
      const body = request.body as Schemas["AssignmentRequestRequest"];
      currentRow = { ...currentRow, courier: body.courier_id, revision: currentRow.revision + 1 };
      return Response.json({ revision: currentRow.revision, schedule_revision: 21 });
    },
  });
}
