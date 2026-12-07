# FLD-23: offline sync, retries, clock skew, idempotency, revoked access

- **Roles:** courier (mobile outbox and SyncEngine), admin (revokes sessions in W48/W49), backend (`/field/sync/`).
- **Goal:** everything captured offline reaches the server exactly once, in capture order, whatever the network, the clock or the session does. Doubtful events go to review, never silently lost; a revoked phone gets at most one final upload.
- **Priority:** P1.
- **Status:** COMPLETO-RECORRIDO for the server contract (S1–S8 plus the idempotent resends in FLD-13/16/17/18) and COMPLETO-AUTO for the phone engine (73 node tests). Real radio loss, app kill, Doze and SQLCipher on the S24 are NOT VERIFIED (#431).

## Diagram

```mermaid
sequenceDiagram
  participant M as Phone outbox (SQLite)
  participant E as SyncEngine (one pass at a time)
  participant API as POST /api/v1/field/sync/
  M->>E: pending events in capture order (client UUIDs)
  E->>API: {device_id, sent_at, cursor, events[<=200]} Bearer
  alt 200
    API-->>E: results[] per event (accepted / in_review / rejected) + changes (cursor)
    E->>M: store each verdict, save cursor and versions
  else 429 sync_in_progress / throttled
    API-->>E: Retry-After -> wait, resend the same batch
  else 413
    E->>E: split the batch, park a single oversized event
  else 401 / 403
    E->>E: stop until sign-in / permission; keep events
  else no network / 5xx
    E->>E: backoff (min, x2, cap 300 s), keep events
  end
  Note over API: same UUID -> stored result; sent_at skew > threshold -> whole batch in_review
  Note over API: admin revoke with allow_final_upload -> one more upload (in_review), then 401
```

## Steps

| # | Layer | Case | Endpoint / code | Effect | Status · evidence |
|---|---|---|---|---|---|
| 1 | phone | capture while offline | outbox insert in the capture transaction | kept, counted as an attempt when sent with no network | COMPLETO-AUTO (`sync-pass.test.ts` "keeps the events and counts an attempt when there is no network") |
| 2 | phone + API | normal pass | `POST /field/sync/` | events in capture order with the device id and cursor; pulls while `has_more` | COMPLETO-AUTO (`sync-pass.test.ts` "sends events in capture order…"); COMPLETO-RECORRIDO (every replay) |
| 3 | API | same UUID resent (lost response) | stored `FieldEvent` | same result, nothing re-applied | COMPLETO-RECORRIDO (FLD-13 R1b, FLD-16 C2, FLD-17 V8b, FLD-18 F4); COMPLETO-AUTO (`test_sync_idempotency.py`) |
| 4 | API | phone clock 2 h wrong (`sent_at` skewed) | `clock_skew_review_seconds` = 300 | `in_review clock_skew` | COMPLETO-RECORRIDO (S1) |
| 5 | API | capture 3 h old, phone clock right at send time | — | `accepted` (age alone is not skew, `field_sync/clock.py:1-7`) | COMPLETO-RECORRIDO (S2) |
| 6 | API | unknown payload key / unknown event type | strict serializers, registry | `rejected invalid_payload {egg_count: unknown_field}`; `rejected unsupported_event_type` | COMPLETO-RECORRIDO (S3) |
| 7 | API + phone | 201 events | `SYNC_MAX_EVENTS` = 200 | 413 `payload_too_large`, nothing stored; the phone splits and remembers the smaller size | COMPLETO-RECORRIDO (S4); COMPLETO-AUTO (`sync-pass.test.ts` "sends smaller batches after a 413…") |
| 8 | API | body names another device | session ↔ device | 403 `device_mismatch` | COMPLETO-RECORRIDO (S5) |
| 9 | API + phone | invalid or expired token | bearer auth | 401 `invalid_token`; the phone stops until sign-in, events kept | COMPLETO-RECORRIDO (S6); COMPLETO-AUTO (`sync-failure.test.ts` "stops until sign-in for every authentication code and for any 401") |
| 10 | API + phone | another request of the same courier in progress | courier try-lock | 429 `sync_in_progress` with Retry-After; the phone waits and resends | COMPLETO-RECORRIDO (seen 3–9 s after most syncs, G1); COMPLETO-AUTO (`sync-failure.test.ts` "waits as long as the server asks on sync_in_progress and throttling…") |
| 11 | admin W49 + API | revoke sessions with final upload | `POST /users/{id}/revoke-device-sessions/ {allow_final_upload: true}` | GETs → 401 `session_revoked`; one more sync is processed; the next → 401 | COMPLETO-RECORRIDO (S7–S7c); COMPLETO-AUTO (`test_sync_api.py::test_a_revoked_phones_final_upload_lands_in_review_and_works_only_once`, `session-end.test.ts`) |
| 12 | admin + API | revoke without final upload | same, `{}` | next sync 401 `session_revoked`; the courier can sign in again | COMPLETO-RECORRIDO (S8, S8b) |
| 13 | phone | app killed mid-send | outbox `sending` rows | put back in the queue at start-up, then sent | COMPLETO-AUTO (`sync-engine.test.ts` "puts events a killed app left in sending back in the queue at startup…"); device NOT VERIFIED |
| 14 | phone | permission or membership revoked | 403 | projections revoked, queued events stay unsent | COMPLETO-AUTO (`sync-failure.test.ts` "stops for a missing permission") |

## Replay evidence (isolated stack `wbflows`, 2026-12-07)

Scripts: `fld23.py`, `fld23b.py` (couriers `demo-courier-4` and `demo-courier-5`, admin `demo-admin`). Events used `incident.comment` on the courier's own open incident I-000010, which needs no shift.

- **S1:** `sent_at` and `device_time` 2 h behind → `in_review clock_skew`.
- **S2:** `device_time` 3 h ago, `sent_at` now → `accepted`.
- **S3:** extra key `egg_count` → `rejected invalid_payload {fields: {egg_count: [unknown_field]}}`; type `ovitrap.teleport` → `rejected unsupported_event_type {type, schema_version}`.
- **S4:** 201 events → 413 `payload_too_large`. **S5:** body `device_id` ≠ session device → 403 `device_mismatch`. **S6:** bearer `not-a-token` → 401 `invalid_token`.
- **S7:** first revoke attempt → `429 administration_in_progress` (retried). Revoke with `allow_final_upload: true` → `{revoked_sessions: 2}`. `GET /incidents/mine/` → 401 `session_revoked`. Final sync → 200 (its `record.void` of a missing id was `rejected void_target_not_found`: rejection beats review, `test_in_a_final_upload_the_final_upload_status_beats_clock_skew_and_rejection_beats_both`). Next sync → 401 `session_revoked`.
- **S8:** revoke without final upload → next sync 401 `session_revoked`; a new login works.
- **Idempotency elsewhere:** shift close, incident report, incident comment, observation reply and void resends all returned the stored result.

## Lists, states and validations
- Envelope: `{device_id, sent_at, cursor?, events[≤200]}`, body ≤ 1 MB (`SYNC_MAX_BODY_BYTES`), event `{id, type, schema_version, device_time, shift_id, gps, rules_version, catalog_version, manual_capture, voids_event_id, payload}`. `sent_at` outside the plausible range → validation error; one event's absurd time rejects only that event (`test_sync_hardening.py`).
- Per-event verdicts: `accepted`, `in_review` (code, e.g. `clock_skew`, `captured_after_shift_close`, `causal_parent_pending`), `rejected` (code + params). Rejected and in-review events also open a W30 item and notices to supervisors.
- Throttle: `THROTTLE_FIELD_SYNC_RATE` 60/min per device (`backend/config/settings/base.py:195`).
- Phone backoff: grows per failure, keeps at least half the ceiling, cap 300 s; honours the server's Retry-After within bounds (`sync-failure.test.ts` "retry timing").

## Mid-flow failures

Covered by the steps above. The phone keeps unsent work in every failure; only a definitive final 401/403 after revocation erases the retained token pair, never the events (`session-end.test.ts` "a definitive final 401/403 erases the pair without deleting unsent work").

## Tests that prove it

| Layer | File | Command | Result 2026-12-07 |
|---|---|---|---|
| Mobile | `sync-engine`, `sync-pass`, `sync-failure`, `outbox-repository`, `outbox-status`, `outbox-action`, `session-end`, `auth-sync`, `idle-sync-cadence`, `connectivity`, `chip-state` (`.test.ts`) | `cd mobile && node --experimental-strip-types --test test/<file>` | 73/73 pass |
| Backend | `test_sync_api.py`, `test_sync_clock.py`, `test_sync_idempotency.py`, `test_sync_hardening.py`, `test_sync_ingest.py`, `test_notification_sync_49.py` | `pytest` in the wbflows api container, DB `wbf_b` | 338/338 pass (shared run of 17 files) |
| Web | none (no web screen in this flow) | — | — |

## Gaps found in this flow
- **FLD-23-G1:** after a sync, the worker's notification generation takes the same courier try-lock (`backend/accounts/services.py:180-189`, `backend/field_sync/services.py:211`). The courier's next bootstrap, sync or login gets `429 sync_in_progress` for 3–9 s on this stack (FLD-16 C4, FLD-18 F3–F5). The worker log shows `generate_field_event_notifications` retrying on `SyncInProgressError` too. The sync engine waits correctly. Whether every other phone call (bootstrap, refresh screens, login) shows a calm retry was not checked. Blocks: no / no. Destination: #431 (observe on device); backlog if it is visible.
- **FLD-23-G2:** the same UUID with different content returns the stored result and only logs a warning (pilot G-PILOT-4, `field_sync/services.py:765-771`). Low risk.
- **FLD-23-G3:** radio loss mid-request, force-stop during send, Doze, SQLCipher reopen and a real expired access token on the S24 are untested on hardware. Destination: #431.
- **Note (stack):** no Celery beat on `wbflows`, so `notify_silent_devices` ("device not uploading") and the notice recovery jobs were not replayed. NOT VERIFIED.
