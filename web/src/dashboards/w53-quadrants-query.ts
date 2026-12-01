import { unwrap } from "@wolbachia/api-client";
import type { ApiClient } from "@wolbachia/api-client";
import type { LookupOption } from "../lookups/lookup-sources";
import { orgScopedQueryOptions } from "../session/org-scoped-query";
import type { SessionIdentity } from "../session/org-scoped-query";

const PICKER_PAGE_SIZE = 100;
interface QuadrantChoiceRequest {
  client: ApiClient;
  center: string;
  signal: AbortSignal;
}

/** Only bounded names-only picker pages are collected; record tables stay server-paged. */
async function loadQuadrantChoices({ client, center, signal }: QuadrantChoiceRequest) {
  const choices: LookupOption[] = [];
  let page = 1;
  for (;;) {
    const answer = unwrap(
      await client.GET("/api/v1/lookups/quadrants/", {
        params: {
          query: {
            page,
            page_size: PICKER_PAGE_SIZE,
            ordering: "code",
            ...(center ? { center } : {}),
          },
        },
        signal,
      }),
    );
    choices.push(
      ...answer.results.map((quadrant) => ({ value: quadrant.id, label: quadrant.code })),
    );
    if (!answer.next) return choices;
    page += 1;
  }
}

export function w53QuadrantsOptions(client: ApiClient, identity: SessionIdentity, center: string) {
  return orgScopedQueryOptions(identity, {
    key: ["w53", "quadrant-choices", center],
    queryFn: ({ signal }) => loadQuadrantChoices({ client, center, signal }),
  });
}
