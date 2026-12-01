import type { Schemas } from "@wolbachia/api-client";
import { createFakeApi, FAKE_IDENTITY, makeMe } from "../test/fake-api";
import type { FakeApi } from "../test/fake-api";

export const RISK_WEEK = "2026-11-09";
export const IMPORT_ID = "00000000-0000-4000-8000-000000000158";
export const RISK_SCOPE: Schemas["MeScope"] = {
  centers: { mode: "all", ids: [] },
  quadrants: { mode: "all", ids: [] },
};

export function preview(overrides: Partial<Schemas["Import"]> = {}): Schemas["Import"] {
  return {
    id: IMPORT_ID,
    file_hash: "hash-of-upload",
    preview_rows: [{ block_code: "MZ-158", category: "high", protocol: "Protocol 158" }],
    errors: [],
    source: "official_import",
    week_start: RISK_WEEK,
    revision: 1,
    applied_at: null,
    created_by: "author-id",
    created_by_name: "Risk Author",
    created_at: "2026-11-08T12:00:00Z",
    ...overrides,
  };
}

const RISK_PAGE = {
  count: 1,
  next: null,
  previous: null,
  results: [
    {
      id: "risk-version-id",
      block: "block-id",
      code: "MZ-158",
      week_start: RISK_WEEK,
      category: "high",
      source: "official_import",
      origin: IMPORT_ID,
      protocol: "Protocol 158",
      revision: 3,
      created_by: "author-id",
      created_by_name: "Risk Author",
      created_at: "2026-11-08T12:00:00Z",
    },
  ],
};

function withUpload(api: FakeApi) {
  return async (request: Request) => {
    if (!request.url.includes("risk-category-import-uploads")) return api.fetch(request);
    api.requests.push({
      method: request.method,
      path: new URL(request.url).pathname,
      headers: request.headers,
      signal: request.signal,
      body: undefined,
    });
    return Response.json(
      { upload_id: "upload-id", sha256: "hash-of-upload", size: 70 },
      {
        status: 201,
        headers: { "X-Session-Identity": FAKE_IDENTITY },
      },
    );
  };
}

export function riskApi(importPreview = preview()) {
  const me = makeMe({ permissions: ["schedule.read", "risk_import.apply"], scope: RISK_SCOPE });
  const api = createFakeApi({
    "GET /api/v1/me/": () => Response.json(me),
    "POST /api/v1/risk-category-imports/": () => Response.json(importPreview, { status: 201 }),
    [`POST /api/v1/risk-category-imports/${IMPORT_ID}/apply/`]: () =>
      Response.json({
        id: "application-id",
        risk_import: IMPORT_ID,
        applied_at: "2026-11-09T12:00:00Z",
        applied_by: "author-id",
      }),
    "GET /api/v1/risk-categories/": () => Response.json(RISK_PAGE),
  });
  return { ...api, fetch: withUpload(api), me };
}
