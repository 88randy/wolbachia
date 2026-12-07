# Flow: courier checks an ovitrap, the office sees it

- **Roles:** courier (mobile), supervisor (web, W30 review queue and W4 point page); entomologist downstream (W34 bag reception).
- **Goal:** a weekly check of an installed ovitrap reaches the server as an idempotent event. Its reading and bag show on the web, or it waits in the review queue when a gate fires.
- **Priority:** P1 (core of #431).
- **Status:** COMPLETO-RECORRIDO for the server and web path. Mobile screens are COMPLETO-AUTO (node tests) and NOT VERIFIED on the device.

## Diagram

```mermaid
sequenceDiagram
  actor C as Courier (P11 scanner / P14 check)
  participant M as Phone (SQLite outbox)
  participant API as POST /api/v1/field/sync/
  participant R as Review queue (W30)
  actor S as Supervisor (web)
  C->>M: scan OVT code, finding, paddle?, eggs Yes/No, bag, prepare, confirm
  M->>M: saveGate + outbox write (ovitrap.check, client UUID) in one transaction
  M->>API: batch {device_id, sent_at, events[]} (Bearer device token)
  API->>API: payload strict, shift guard, clock skew, GPS/speed/due gates
  alt all gates pass
    API-->>M: accepted -> OvitrapReading + Bag written
  else a gate fires
    API-->>M: in_review (no reading yet) -> ReviewItem
    S->>R: open /operations/reviews, read evidence
    S->>API: POST /review-items/{id}/accept/ {reason, expected_revision}
    API->>API: re-runs check_ovitrap -> OvitrapReading + Bag
  end
  S->>API: GET /readings/?point=..., /ovitraps/{id}/history/
  Note over S: W4 point page shows the check (has eggs) and the bag
```

## Steps

| # | Screen | Action | Endpoint | Effect | Next | Status · evidence |
|---|---|---|---|---|---|---|
| 1 | P (login) | courier signs in on the phone | `POST /api/v1/auth/login/` with `device_id` | Device + DeviceSession; Bearer access/refresh | bootstrap | COMPLETO-RECORRIDO (replay R1) |
| 2 | (background) | phone downloads assignment, catalog, rules | `GET /field/bootstrap/`, `/field/catalog/`, `/field/rules/` | catalog version archived for later resolution | open shift | COMPLETO-RECORRIDO (R1: 35 assignments, 116 ovitraps, 14 catalogs) |
| 3 | P (shift open) | courier opens the shift with a motorcycle | sync `shift.open` | Shift OPEN | capture | COMPLETO-RECORRIDO (R2: `accepted`) |
| 4 | P11 → P14 | scan OVT code, answer finding / paddle / eggs Yes/No / bag / prepare / confirm | none (local) | `saveGate` validates; outbox row + projection in one SQLite transaction | sync | COMPLETO-AUTO (`mobile/test/m-08.test.ts`); screen NOT VERIFIED on device (#431) |
| 5 | (background) | outbox sends the batch | `POST /field/sync/` | `FieldEvent` stored by client UUID; result per event | — | COMPLETO-RECORRIDO (R3), COMPLETO-AUTO (`mobile/test/sync-pass.test.ts`) |
| 6a | — | gates pass | — | `OvitrapReading` + `Bag` | W4 | COMPLETO-AUTO (`backend/tests/test_ovitraps_b_14.py`) |
| 6b | — | a gate fires (R3 hit `ovitrap_speed_anomaly`) | — | `in_review`, ReviewItem, no reading | W30 | COMPLETO-RECORRIDO (R3) |
| 7 | W30 `/operations/reviews` | supervisor opens the item, accepts with reason | `GET /review-items/`, `POST /review-items/{id}/accept/` | decision rev 1, reading and bag created | W4 | COMPLETO-RECORRIDO (R4: 201; a second accept with the same revision gives 409 `review_conflict`; the item leaves the default "Pending" filter in the browser) |
| 8 | W4 `/quadrants/Q-MER-02/points/Q-MER-02-B1-P4` | supervisor reads the history | `GET /readings/?point=`, `/ovitraps/?point=`, `/ovitraps/{id}/history/` | row "7 Dec 2026, OVT-0003, has eggs: Yes"; bag `B-WBF-…`, week 2026-W50 | W34 (lab) | COMPLETO-RECORRIDO (R5, browser) |

## Replay evidence (isolated stack `wbflows`, 2026-12-07)

The replay scripts are kept outside git. They run in the API container, log in like the phone (with `device_id`) and send envelopes built from `field_sync/serializers.py` and `ovitraps/payloads.py`.

- **R1:** `demo-courier-1` mobile login 200, bootstrap 200, catalog 200, rules 200. The rules include `clock_skew_review_seconds = 300`, so the clock gate is active in the demo seed.
- **R2:** `shift.open` with motorcycle `M-DEMO-01` → `accepted`.
- **R3:** `ovitrap.check` on OVT-0003 (point Q-MER-02-B1-P4), paddle present, has eggs, 27 °C, 70 %, GPS on the point with 5 m accuracy → `in_review`, `ovitrap_speed_anomaly`.
  - Cause: the seed's previous capture by the same courier makes the implied speed too high.
  - An immediate resend of the same batch returned HTTP 429 (per-device throttle). The phone handles this by waiting for `Retry-After` (`sync-failure.ts`).
- **R4:** `demo-supervisor` web session (CSRF + cookie). The item detail shows `can_accept: true` with no blockers. Accept → 201 `accepted`. The repeat → 409 `review_conflict`. The readings for the point went from 8 to 9, the newest with `has_eggs: true`.
- **R5:** browser. W30 lists only the 3 other pending items. W4 shows the 7 Dec check (Yes) at the top of "What happened here" and bag `B-WBF-A7A2B4` (2026-W50) under "Bags collected here".

## Lists, states and validations
- **W30:** server-side paging (25), ordering `created_at|event_type|kind|code`, filters `kind`, `search` and decision state ("Pending" is the visible default). Decisions use a revision for optimistic concurrency (409 on a stale revision). Void requires a reason with the minimum length from the backend.
- **W4:** voided rows are hidden behind "Show voided", then struck through with the reason. Without `ovitrap.read` / `reading.read` the history is hidden and not requested.
- **Phone validations:** `saveGate` order is context → scope → capture week → Other/photo → check fields → prepare → correction reason → policy acknowledgement. Eggs is Yes/No only; the server rejects any count key.

## Mid-flow failures

| Failure | Behaviour | Evidence |
|---|---|---|
| No network | event stays in the outbox, retried with backoff (2 s × 2, cap 300 s) | `mobile/test/sync-pass.test.ts` "keeps the events and counts an attempt when there is no network" |
| Session expired | sync blocks `needsLogin`, events kept | `sync-pass.test.ts` "keeps the events untouched and stops when the token expired while offline" |
| Permission or membership revoked | 403 → `forbidden`, downloaded projections revoked, queued events stay unsent | `sync-failure.test.ts` "stops for a missing permission" |
| Device revoked | final upload lands everything `in_review`, once | `backend/tests/test_sync_api.py::test_a_revoked_phones_final_upload_lands_in_review_and_works_only_once` |
| Same UUID resent | stored result returned; another org's UUID gives `EVENT_ID_CONFLICT` | `backend/tests/test_sync_idempotency.py` |
| Second check in the same epi week | rejected `ovitrap_reading_exists`; the courier must void and correct | `test_ovitraps_b_14.py::test_lagged_check_repeat_void_and_correction_preserve_lab_provenance` |
| Clock skew > 300 s | whole batch `in_review` | `backend/tests/test_sync_clock.py` |
| Stale revision on a review decision | 409 `review_conflict` | R4; `web/src/operations/reviews/reviews.test.tsx` "409 retains reason…" |

## Tests that prove it

| Layer | File | Command | Result 2026-12-07 |
|---|---|---|---|
| Mobile | `mobile/test/m-08.test.ts`, `sync-pass.test.ts`, `sync-failure.test.ts`, `capture-catalog-guard.test.ts`, `outbox-repository.test.ts` | `cd mobile && node --experimental-strip-types --test test/<file>` | 71/71 pass |
| Web | `web/src/quadrants/point/*.test.ts(x)`, `web/src/operations/reviews/*.test.ts(x)` | `cd web && npx vitest run src/quadrants/point src/operations/reviews` | 6 files, 35/35 pass |
| Backend | `test_ovitraps_b_14.py`, `test_sync_api.py`, `test_sync_clock.py`, `test_sync_idempotency.py`, `test_reviews_b_17.py`, `test_review_effects_113.py` | `pytest <files>` inside the wbflows api container (`DJANGO_SETTINGS_MODULE=config.settings.test`, compose Postgres, never 5432) | 149/149 pass (9 min 44 s) |
| E2E | none crosses phone → server → web; `web/e2e/w-19.spec.ts` mocks the review API | — | gap G-PILOT-1 |

## Gaps found in this flow
- **G-PILOT-1:** no automated test crosses phone → real server → web. The replay above is the only cross-layer evidence. Backlog: a backend test that drives `sync_batch` and then the `/readings/` read as a supervisor.
- **G-PILOT-2:** an `in_review` check is invisible outside W30. There is no reading until accept (`field_sync/services.py:514-520`), and `Reading` has no ingest status. The point page cannot say "a check is waiting for review". Backlog.
- **G-PILOT-3:** the demo seed's capture history puts the first check of a fresh shift in review (`ovitrap_speed_anomaly`). This matters for #431: the tester will see review items they did not expect. The script tells them so.
- **G-PILOT-4:** the same UUID with different content returns the stored result and only logs a warning (`field_sync/services.py:765-771`). Low risk: the phone keeps UUIDs stable.
- **G-PILOT-5:** a supervisor has no web void for an accepted reading. Correction is phone-side (`record.void`) or a reviewer void on a review item. This is consistent with "nothing is deleted", but needs an owner decision (see SUMMARY).
- **Doc drift:** the CLAUDE.md lessons say "Jest" for mobile, but `mobile/package.json` runs `node --test`.
