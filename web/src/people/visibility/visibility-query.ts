import { unwrap, ApiError } from "@wolbachia/api-client";
import type { ApiClient } from "@wolbachia/api-client";
import { orgScopedQueryOptions } from "../../session/org-scoped-query";
import type { SessionIdentity } from "../../session/org-scoped-query";
import type { VisibilityKind, VisibilityLevel } from "./visibility-parts";

export interface VisibilityScope {
  client: ApiClient;
  identity: SessionIdentity;
}
export interface VisibilityTarget {
  kind: VisibilityKind;
  id: string;
}
export interface VisibilityDraft {
  /** The revision the manager reviewed; the server refuses the write when it moved on. */
  revision: number;
  level: VisibilityLevel;
  parts: string[];
}
export const VISIBILITY_RESOURCE = "peopleVisibility";

function read(client: ApiClient, { kind, id }: VisibilityTarget, signal: AbortSignal) {
  const request = { params: { path: { id } }, signal };
  return kind === "training"
    ? client.GET("/api/v1/trainings/{id}/visibility/", request)
    : client.GET("/api/v1/evaluation-rubrics/{id}/visibility/", request);
}

export function visibilityOptions(scope: VisibilityScope, target: VisibilityTarget) {
  return orgScopedQueryOptions(scope.identity, {
    key: [VISIBILITY_RESOURCE, target.kind, target.id],
    queryFn: async ({ signal }) => unwrap(await read(scope.client, target, signal)),
  });
}

export function publishVisibility(
  scope: VisibilityScope,
  target: VisibilityTarget,
  draft: VisibilityDraft & { commandId: string },
) {
  const request = {
    params: { path: { id: target.id } },
    body: {
      command_id: draft.commandId,
      expected_revision: draft.revision,
      level: draft.level,
      parts: draft.parts,
    },
  };
  return target.kind === "training"
    ? scope.client.POST("/api/v1/trainings/{id}/visibility/", request)
    : scope.client.POST("/api/v1/evaluation-rubrics/{id}/visibility/", request);
}

export type VisibilityFailure =
  | { kind: "conflict" }
  | { kind: "partsRequired" }
  | { kind: "partUnknown"; part: string }
  | { kind: "failed" };

const HTTP_CONFLICT = 409;
const HTTP_BAD_REQUEST = 400;

/** The `parts` field error of a 400, when it is one the form knows how to say. */
function partsFailure(error: ApiError): VisibilityFailure {
  const field = error.status === HTTP_BAD_REQUEST ? error.envelope?.fields?.["parts"]?.[0] : null;
  if (field?.code === "visibility_parts_required") return { kind: "partsRequired" };
  if (field?.code !== "visibility_part_unknown") return { kind: "failed" };
  const part = field.params["part"];
  return { kind: "partUnknown", part: typeof part === "string" ? part : "" };
}

/** What the form says about a refused publish: the stale revision, a `parts` error or a generic one. */
export function visibilityFailure(error: unknown): VisibilityFailure {
  if (!(error instanceof ApiError)) return { kind: "failed" };
  return error.status === HTTP_CONFLICT ? { kind: "conflict" } : partsFailure(error);
}
