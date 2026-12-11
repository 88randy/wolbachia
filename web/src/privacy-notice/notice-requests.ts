import { unwrap } from "@wolbachia/api-client";
import type { ApiClient, Schemas } from "@wolbachia/api-client";
import type { Locale } from "@wolbachia/i18n";
import { orgScopedQueryOptions } from "../session/org-scoped-query";
import type { SessionIdentity } from "../session/org-scoped-query";

export type Notice = Schemas["Notice"];

/** The current notice in the user's language (the server falls back to es-MX without an English body). */
export function noticeOptions(client: ApiClient, identity: SessionIdentity, locale: Locale) {
  return orgScopedQueryOptions(identity, {
    key: ["privacy-notice", locale],
    queryFn: async ({ signal }) =>
      unwrap(
        await client.GET("/api/v1/privacy-notice/", {
          // The generated schema does not declare `locale` yet (gap reported in #120): the server reads it.
          params: { query: { locale } as never },
          signal,
        }),
      ),
  });
}

interface Acknowledgment {
  notice: Notice;
  locale: Locale;
  consents: Readonly<Record<string, boolean>>;
}

/** Receipt of the version (never consent) plus one explicit yes/no per optional purpose. */
export async function acknowledgeNotice(client: ApiClient, ack: Acknowledgment) {
  const { notice, locale, consents } = ack;
  return unwrap(
    await client.POST("/api/v1/privacy-notice/acknowledgments/", {
      body: {
        version: notice.version,
        channel: "web",
        locale,
        optional_purpose_consents: Object.fromEntries(
          notice.purposes.map((purpose) => [purpose, consents[purpose] === true]),
        ),
      },
    }),
  );
}
