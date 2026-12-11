import { unwrap } from "@wolbachia/api-client";
import type { ApiClient, Schemas } from "@wolbachia/api-client";
import { orgScopedQueryOptions } from "../../session/org-scoped-query";
import type { SessionIdentity } from "../../session/org-scoped-query";

export const NOTICE_MANAGE = "privacy_notice.manage";
export type NoticeVersion = Schemas["NoticeHistory"];

/** Insert-only history of published versions, newest first (the server owns the order). */
export function noticeVersionsOptions(client: ApiClient, identity: SessionIdentity) {
  return orgScopedQueryOptions(identity, {
    key: ["privacy-notice", "versions"],
    queryFn: async ({ signal }) =>
      unwrap(await client.GET("/api/v1/privacy-notice/versions/", { signal })),
  });
}

export interface NoticeDraft {
  version: string;
  bodyEs: string;
  bodyEn: string;
  purposes: string;
}

export const EMPTY_NOTICE_DRAFT: NoticeDraft = {
  version: "",
  bodyEs: "",
  bodyEn: "",
  purposes: "",
};

export function purposeCodes(text: string): string[] {
  return [
    ...new Set(
      text
        .split(",")
        .map((code) => code.trim())
        .filter((code) => code !== ""),
    ),
  ];
}

export async function publishNotice(client: ApiClient, draft: NoticeDraft) {
  return unwrap(
    await client.POST("/api/v1/privacy-notice/versions/", {
      body: {
        version: draft.version.trim(),
        body_es_mx: draft.bodyEs.trim(),
        body_en: draft.bodyEn.trim(),
        purposes: purposeCodes(draft.purposes),
      },
    }),
  );
}
