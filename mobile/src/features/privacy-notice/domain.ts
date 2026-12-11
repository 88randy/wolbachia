import type { FieldEventEnvelope } from "../../outbox/outbox-event.ts";
import type { PrivacyNoticeRow } from "./projection-state.ts";

export const PRIVACY_NOTICE_EVENT_TYPE = "privacy.notice_acknowledge";
const DEFAULT_LOCALE = "es-MX";

/** The row in the person's language, else es-MX (the server does the same), else any row. */
export function pickNotice(
  rows: readonly PrivacyNoticeRow[],
  locale: string,
): PrivacyNoticeRow | null {
  return (
    rows.find((row) => row.locale === locale) ??
    rows.find((row) => row.locale === DEFAULT_LOCALE) ??
    rows[0] ??
    null
  );
}

export interface ServerNotice {
  readonly version: string;
  readonly acknowledged: boolean;
}

/**
 * The phone blocks until the CURRENT version is acknowledged, on this phone or (from the sign-in
 * answer) on the server; a new version asks again. No notice downloaded means nothing to ask.
 */
export function isAcknowledgmentRequired(input: {
  readonly notice: PrivacyNoticeRow | null;
  readonly localVersion: string | null;
  readonly server: ServerNotice | null;
}): boolean {
  const { notice, localVersion, server } = input;
  if (notice === null) return false;
  if (localVersion === notice.version) return false;
  return !(server?.acknowledged === true && server.version === notice.version);
}

/** One yes/no per listed optional purpose; a refused purpose is recorded as refused. */
export function consentsOf(
  purposes: readonly string[],
  given: ReadonlySet<string>,
): Record<string, boolean> {
  return Object.fromEntries(purposes.map((code) => [code, given.has(code)]));
}

/** The id is generated on the phone; the server keeps one receipt per person and version, so a resend is harmless. */
export function acknowledgmentEvent(input: {
  readonly id: string;
  readonly notice: PrivacyNoticeRow;
  readonly consents: Readonly<Record<string, boolean>>;
  readonly deviceTime: string;
  readonly rulesVersion: string;
  readonly catalogVersion: string;
}): FieldEventEnvelope {
  const { notice } = input;
  return {
    id: input.id,
    type: PRIVACY_NOTICE_EVENT_TYPE,
    schema_version: 1,
    device_time: input.deviceTime,
    shift_id: null,
    gps: null,
    rules_version: input.rulesVersion,
    catalog_version: input.catalogVersion,
    manual_capture: false,
    voids_event_id: null,
    payload: {
      version: notice.version,
      locale: notice.locale,
      optional_purpose_consents: input.consents,
    },
  };
}
