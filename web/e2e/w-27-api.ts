import type { Page, Route } from "@playwright/test";
import type { Schemas } from "@wolbachia/api-client";
import { makeMe } from "../src/test/fake-api";
import { mockApi } from "./fixtures/mock-api";

export const PERMIT_ID = "27000000-0000-4000-8000-000000000001";
export const PERMIT_CODE = "P-014";
const TYPE_ID = "27000000-0000-4000-8000-000000000002";
const QUADRANT_ID = "27000000-0000-4000-8000-000000000003";
export const QUADRANT_CODE = "Q-08";
const DOCUMENT_ID = "27000000-0000-4000-8000-000000000004";
const UPLOAD_ID = "27000000-0000-4000-8000-000000000005";
const CLOCK = "2026-01-01T06:00:00Z";
/** A real PDF header: the web client checks the file signature before it uploads. */
export const PDF_BYTES = Buffer.from("%PDF-1.4\n%synthetic permit document\n");

const GEOMETRY = {
  type: "Polygon" as const,
  coordinates: [
    [
      [-99.1, 19.4],
      [-99.0, 19.4],
      [-99.0, 19.5],
      [-99.1, 19.5],
      [-99.1, 19.4],
    ],
  ],
};

const pageOf = <T>(results: T[]) => ({
  count: results.length,
  next: null,
  previous: null,
  results,
});

const PERMIT_TYPE: Schemas["PermitType"] = {
  id: TYPE_ID,
  code: "STATE",
  name: "Convenio estatal",
  requirements: { max_gps_accuracy_m: 25 },
  created_by: null,
  created_at: CLOCK,
};

const QUADRANT: Schemas["QuadrantLookup"] = {
  id: QUADRANT_ID,
  code: QUADRANT_CODE,
  center: "27000000-0000-4000-8000-000000000006",
  current_version: { geometry: GEOMETRY },
};

const VERSION: Schemas["PermitVersion"] = {
  id: DOCUMENT_ID,
  permit: PERMIT_ID,
  revision: 1,
  type: TYPE_ID,
  requirements: { max_gps_accuracy_m: 25 },
  number: "014/2026",
  authority: "Secretaría de Salud",
  official_document: DOCUMENT_ID,
  document_attestation: "Verificado en ventanilla",
  geometry: GEOMETRY,
  valid_from: CLOCK,
  valid_to: "2027-12-31T06:00:00Z",
  created_by: null,
  created_at: CLOCK,
};

const SUSPENSION = (revision: number): Schemas["PermitSuspension"] => ({
  id: "27000000-0000-4000-8000-000000000007",
  permit: PERMIT_ID,
  revision,
  reason: "La autoridad pidió pausar el permiso",
  effective_from: "2026-11-10T16:00:00Z",
  notices: [{ kind: "courier", status: "recorded", count: 2 }],
  created_by: null,
  created_at: "2026-11-10T16:00:00Z",
});

function permitAt(revision: number, isSuspended: boolean): Schemas["Permit"] {
  return {
    id: PERMIT_ID,
    code: PERMIT_CODE,
    center: "c1",
    center_code: "C-07",
    quadrant: QUADRANT_ID,
    quadrant_code: QUADRANT_CODE,
    type_name: PERMIT_TYPE.name,
    revision,
    current_version: VERSION,
    suspension: isSuspended ? SUSPENSION(revision) : null,
    blocked_by: isSuspended
      ? [{ reason: "permit_suspended", unblocked_by_role: "admin", link: "" }]
      : [],
    created_by: null,
    created_at: CLOCK,
  };
}

const UPLOAD_GRANT = {
  upload_id: UPLOAD_ID,
  url: `/api/v1/field/uploads/${UPLOAD_ID}/content/`,
  method: "PUT",
  headers: { "Upload-Lease": "synthetic-upload-lease" },
  expires_at: "2027-01-01T00:00:00Z",
};

export interface RecordedWrite {
  path: string;
  body: unknown;
}

interface State {
  isSuspended: boolean;
}

type Fulfill = Parameters<Route["fulfill"]>[0];

/** Answer of each path the W43-W45 journeys touch; a path that is not here falls through. */
const ANSWERS: Record<string, (state: State) => Fulfill> = {
  "GET /api/v1/permit-types/": () => ({ json: pageOf([PERMIT_TYPE]) }),
  "GET /api/v1/lookups/quadrants/": () => ({ json: pageOf([QUADRANT]) }),
  "GET /api/v1/permits/": (state) => ({ json: pageOf([permitAt(1, state.isSuspended)]) }),
  [`GET /api/v1/permits/${PERMIT_ID}/`]: (state) => ({ json: permitAt(1, state.isSuspended) }),
  "POST /api/v1/permits/": () => ({ status: 201, json: permitAt(1, false) }),
  [`POST /api/v1/permits/${PERMIT_ID}/versions/`]: () => ({
    status: 201,
    json: permitAt(1, false),
  }),
  [`POST /api/v1/permits/${PERMIT_ID}/suspend/`]: (state) => {
    state.isSuspended = true;
    return { status: 201, json: permitAt(2, true) };
  },
  [`GET /api/v1/permits/${PERMIT_ID}/versions/1/document/`]: () => ({
    contentType: "application/pdf",
    body: PDF_BYTES,
  }),
  "POST /api/v1/field/uploads/": () => ({ status: 201, json: UPLOAD_GRANT }),
  [`PUT /api/v1/field/uploads/${UPLOAD_ID}/content/`]: () => ({ status: 204 }),
  [`POST /api/v1/field/uploads/${UPLOAD_ID}/finalize/`]: () => ({
    json: { id: UPLOAD_ID, state: "verified", verified_at: CLOCK },
  }),
};

/** Fake permits API on top of the session mock; every POST body is kept for the assertions. */
export async function mockPermitJourney(page: Page) {
  const writes: RecordedWrite[] = [];
  const state: State = { isSuspended: false };
  const scope = { mode: "all" as const, ids: [] };
  const me = makeMe({
    permissions: ["permit.manage", "permit.suspend"],
    scope: { centers: scope, quadrants: scope },
  });
  await mockApi(page, { me });
  await page.route("**/api/v1/**", (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    const answer = ANSWERS[`${request.method()} ${path}`];
    if (!answer) return route.fallback();
    if (request.method() === "POST") {
      writes.push({ path, body: request.postDataJSON() as unknown });
    }
    return route.fulfill(answer(state));
  });
  return { writes, me };
}
