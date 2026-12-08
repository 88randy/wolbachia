# ACC-06: privacy notice acknowledgment

- **Roles:** every active member (courier on the phone, office profiles on the web). Publishing a notice version has no role: there is no admin API or screen (seed or Django shell only).
- **Goal:** the organization publishes a privacy notice (versioned, per locale, with optional purposes). Each user reads the current version and acknowledges it once per version, from the web or the phone; consent to optional purposes is stored apart and refusing them never blocks work. A new version asks again. `GET /me/` tells each client whether the current version is acknowledged.
- **Priority:** P3.
- **Status:** FALTANTE. The backend contract is COMPLETO-AUTO (`test_auth_policy_125.py`, 9 notice tests) and its "not configured" path is COMPLETO-RECORRIDO (N1–N8). But no web or mobile code calls `/privacy-notice/` or reads `me.notice` (ACC-06-G1), there is no way to publish a notice except the Django shell (G2), and the demo seed publishes none (G3), so no user can see or acknowledge a notice today.

## Diagram

```mermaid
sequenceDiagram
  actor O as Operator (shell only)
  participant API as /api/v1
  actor U as User (web or phone)
  O->>API: NoticeVersion {version, locale, effective_from, body, purposes} (no API, G2)
  U->>API: GET /me/ -> notice {version, acknowledged} | null
  U->>API: GET /privacy-notice/?locale -> {version, locale, effective_from, body, purposes, acknowledged}
  U->>API: POST /privacy-notice/acknowledgments/ {version, channel web|mobile, locale, optional_purpose_consents}
  API-->>U: 200 {version, channel, acknowledged_at, consents} (same receipt on repeat)
  alt version is not the current one
    API-->>U: 409 privacy_notice_outdated
  else no notice configured
    API-->>U: 404 privacy_notice_not_configured
  end
  Note over U: no web or mobile screen exists (G1)
```

## Steps

| # | Screen | Action | Endpoint | Effect | Next | Status · evidence |
|---|---|---|---|---|---|---|
| 1 | (none) | publish a notice version | none: `privacy.NoticeVersion` is insert-only (DB trigger) and has no view (`docs/decisions.md` row 205: "Publishing versions has no admin API yet (seed/shell)") | new version shown at next sign-in | 2 | FALTANTE (G2); N7: `POST /privacy-notice/versions/` and `/privacy-notices/` → 404 |
| 2 | web shell / phone after sign-in | learn whether the current notice is acknowledged | `GET /me/` → `notice` (`backend/organizations/serializers.py:99`, `privacy/notice.py:70-72`) | `null` when none; `{version, acknowledged}` otherwise | 3 | server COMPLETO-RECORRIDO (N1, N5, N6: `null`) + COMPLETO-AUTO; no client reads it (G1) |
| 3 | (none) | read the notice in the user's locale | `GET /privacy-notice/?locale=` (`privacy/notice_views.py:50-70`; locale falls back to es-MX, `notice.py:38-53`) | body + purposes + `acknowledged` | 4 | server: 404 path COMPLETO-RECORRIDO (N2, N5b, N5d); configured path COMPLETO-AUTO; UI FALTANTE (G1) |
| 4 | (none) | acknowledge, optionally consenting to purposes | `POST /privacy-notice/acknowledgments/` (`notice_views.py:73-91`, `notice.py:89-115`) | one `NoticeReceipt` per user and version; repeat returns the stored receipt; concurrent writes end in one receipt | — | server COMPLETO-AUTO (tests below) + N3/N4/N5c; UI FALTANTE (G1) |

## Replay evidence (isolated stack `wbflows`, 2026-12-08)

Script outside git: `scratchpad/replay/b7/r1.py`. Users: `demo-courier-4` (phone login), `demo-supervisor-2` and `demo-admin` (web sessions).

- **N1:** courier login `me.notice` → `null`; `GET /me/` → `notice: null`. `me.support` = `{contact: "", work_phone: "+15555550100"}`.
- **N2:** courier `GET /privacy-notice/` → 404 `privacy_notice_not_configured`.
- **N3:** courier acknowledges `v1` (`channel mobile`) → 404 `privacy_notice_not_configured`.
- **N4:** `channel: "fax"` → 400 `validation_error`, `channel: invalid_choice` (validation runs before the notice lookup).
- **N5:** supervisor-2 (web): `me.notice` `null`; `GET` → 404; `?locale=en` → 404; acknowledge → 404.
- **N6:** admin `me.notice` → `null`.
- **N7:** admin `POST /privacy-notice/versions/` and `POST /privacy-notices/` → 404 (no publication route).
- **N8:** anonymous `GET /privacy-notice/` → 401 `not_authenticated`.
- Not replayed: the configured path (acknowledge, repeat, new version, unknown purpose, outdated version). It needs a `NoticeVersion` row, and the brief forbids writing seed data outside the API; there is no API to publish one (G2). It is covered by the tests below.

## Lists, states and validations
- No lists. One current version per organization: the newest `effective_from <= now`; a future version is not current yet, so acknowledging it answers 409 `privacy_notice_outdated`.
- `channel` must be `web` or `mobile`; `version` max 40 chars; `locale` max 5 chars, default `es-MX`, unknown locales fall back to es-MX, then to any row of that version.
- `optional_purpose_consents` is a map `purpose → bool`; an empty map is a valid receipt; a purpose the notice does not list → 400 `privacy_notice_purpose_unknown`.
- The organization comes from the session / `X-Organization`, never from the body; a notice of another organization is unreachable (`test_foreign_organization_notice_is_not_reachable`).
- Both views set `allows_pending_password_change = True`, so a user forced to change the password can still read and acknowledge.

## Mid-flow failures

| Failure | Behaviour | Evidence |
|---|---|---|
| No notice configured | 404 `privacy_notice_not_configured`; `me.notice` `null`; work is never blocked | N1–N5; `test_notice_without_configuration_is_a_coded_404_and_me_has_no_notice` |
| Notice changes while the user reads it | acknowledging the old version → 409 `privacy_notice_outdated`; the client must re-read | `test_unknown_purpose_and_future_versions_are_refused`, `test_a_new_version_requires_a_new_receipt` |
| Double tap / two devices at once | one receipt, same answer to both | `test_acknowledging_twice_keeps_one_receipt`, `test_concurrent_acknowledgments_leave_one_receipt_in_either_winner_order` |
| Refuses optional purposes | receipt with all purposes false; access unchanged | `test_receipt_and_optional_consent_are_separate_and_refusal_keeps_access` |
| Session expired | 401 like any API call | N8 |
| No network on the phone | not applicable today (no mobile client, G1) | — |

## Tests that prove it

| Layer | File | Command | Result 2026-12-08 |
|---|---|---|---|
| Backend | `tests/test_auth_policy_125.py` (23 tests; 9 on the notice: lines 205–351, including `test_notice_and_receipts_are_insert_only` and `test_me_exposes_support_contact_and_session_policy`) | pytest in `wbflows-api-1`, DB `wbf_b`, `--reuse-db` | pass (95/95 in the combined run with the SUP-06, FLD-09 and FLD-25 files) |
| Web | none (no screen) | — | — |
| Mobile | none (no screen; `inventory.md`: "No mobile call to … `privacy-notice`") | — | — |

## Gaps found in this flow
- **ACC-06-G1:** no client shows or acknowledges the notice. `grep -rn "privacy-notice\|privacyNotice\|me.notice"` over `web/src` and `mobile/src` finds nothing; `docs/flows/inventory.md` "Orphan endpoints" lists both routes as "no UI anywhere". The 12-01 audit did not single this flow out. Blocks integral test: no (#431 has no notice step). Production: yes if the organization must show the notice before collecting personal data (GPS track, photos, RFC) — owner/legal question below. Destination: #120 (checklist item: notice screen on web sign-in and phone first unlock, acknowledgment, re-ask on a new version).
- **ACC-06-G2:** no API or screen publishes a notice version (`docs/decisions.md` row 205). An admin must use the Django shell, which needs server access. Blocks integral test: no. Production: yes (the notice text and its changes are owned by the organization, not by developers). Destination: #120 (same checklist: W68 or W61 "privacy notice" section with versions per locale).
- **ACC-06-G3:** the demo seed publishes no notice (`grep NoticeVersion backend/organizations/demo_seed` finds nothing), so even a client could not be exercised on `wbflows`. Blocks integral test: no. Production: no. Destination: #120 (with G1/G2: seed one demo version per locale).
- **Note:** the notice `body` is free text authored by the organization and returned as is. That is content, not API copy, so it does not break the `code` + `params` rule.

## Data left on `wbflows`
- None (every write was refused with 404). Logins created ordinary sessions for `demo-courier-4`, `demo-supervisor-2` and `demo-admin`.

## Questions for the owner
- Must users acknowledge the privacy notice before they can work (blocking), or only see it with a reminder? `docs/decisions.md` row 205 says gating "belongs to the owning workflows" and today nothing gates.
- Who writes and publishes the notice text, in which languages, and which optional purposes (if any) does it list?
- Does the courier see the notice at first sign-in on the phone only, or also on every new version while offline (the phone would need to download it with the bootstrap)?
