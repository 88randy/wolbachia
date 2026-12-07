# Flow FLD-21: GPS track and speed lock (P32); supervisor follows couriers (W28, W29)

- **Roles:** courier (phone tracks in the background during an open shift; P32 locks the screen while riding), supervisor (W28 live map at `/operations/live`, W29 shift track at `/operations/shifts/<code>`, W30 for speed anomalies).
- **Goal:** while a shift is open the phone records filtered GPS fixes and uploads `track.segment` events; the supervisor sees each courier's last position and the shift's route. Above the speed limit the phone locks capture (P32) with an emergency call; a capture that implies an impossible speed between two points goes to review.
- **Priority:** P2.
- **Status:** COMPLETO-RECORRIDO for the server track and speed review, and for W28/W29 reads (API replayed + Vitest). Mobile tracking and P32 are COMPLETO-AUTO (node tests) and NO VERIFICADO on the device (background service, battery, OEM process killing, real speed).
- **Shared steps:** shift open as in [fld-01-open-shift.md](fld-01-open-shift.md); checks as in [fld-04-place-ovitrap.md](fld-04-place-ovitrap.md).

## Diagram

```mermaid
sequenceDiagram
  actor C as Courier
  participant M as Phone (tracker + SafetyLayer)
  participant API as API
  actor S as Supervisor (W28 / W29 / W30)
  M->>M: open local shift -> start tracking; filter fixes (accuracy, jitter, Douglas-Peucker)
  M->>M: speed > speed_lock_kmh -> P32 lock; unlock after speed_unlock_seconds below the limit
  M->>API: every track_upload_interval_seconds: sync track.segment {shift_id, started_at, positions [[offset_s, lat, lng, accuracy]…]}
  API-->>M: accepted (trimmed to the shift) / rejected (shift_not_open, invalid_position, not_ordered)
  C->>M: capture at point B seconds after point A
  M->>API: sync ovitrap.check
  API-->>M: in_review ovitrap_speed_anomaly (implied speed > speed_lock_kmh)
  S->>API: GET /shifts/positions/ (W28), GET /shifts/{id}/track/ (W29)
```

## Steps

| # | Screen | Action | Endpoint | Effect | Next | Status · evidence |
|---|---|---|---|---|---|---|
| 1 | (background tracker) | shift opens; fixes are filtered and cut into segments | rules `track_upload_interval_seconds` (300) | local points, one owner | upload | COMPLETO-AUTO (`courier-track.test.ts` "tracking starts only with an open local shift and stops on close, also offline", "segments are cut on the upload interval, at most 250 positions within the contract"); NOT VERIFIED on device |
| 2 | (background) | upload | sync `track.segment` | segment stored, trimmed to the shift window | W28 | COMPLETO-RECORRIDO (T1, T2) |
| 3 | P32 (`mobile/src/features/safety/P32Screen.tsx`, `SafetyLayer.tsx`, `SpeedPanel.tsx`) | riding above the limit | rules `speed_lock_kmh` (10), `speed_unlock_seconds` (5) | capture locked, emergency call stays available | unlock | COMPLETO-AUTO (`m-16.test.ts` "locks at the configured speed and not below it", "unlocks only after the interval of fresh fixes below the unlock speed"); NOT VERIFIED on device |
| 4 | P9/P10 capture | check at a point too far, too soon | sync `ovitrap.check` | `in_review ovitrap_speed_anomaly` | W30 | COMPLETO-RECORRIDO (T5) |
| 5 | W28 `/operations/live` (`use-live-shifts.ts`, `use-live-tracking.ts`, `track-queries.ts:27`) | supervisor sees last positions | `GET /shifts/positions/` | JOR-0277 at its last fix, with age | W29 | COMPLETO-RECORRIDO (T3) + Vitest W28 11/11 |
| 6 | W29 track card (`ShiftTrackCard.tsx`, `TrackSegmentsTable.tsx`, `track-queries.ts:46`) | supervisor reads the route | `GET /shifts/{id}/track/` | 2 segments, `pending_review_count` | — | COMPLETO-RECORRIDO (T4) + Vitest W29 17/17 |

## Replay evidence (isolated stack `wbflows`, 2026-12-07)

Scripts `scratchpad/replay/a4/trk.py`, `spd.py`, `asg.py`, `rv.py`. Courier `demo-courier-2` on shift JOR-0277 (opened in [fld-20-motorcycle-change.md](fld-20-motorcycle-change.md) X7); supervisor `demo-supervisor`.

- **T1:** `track.segment` with 3 positions → `accepted`; resending the same UUID returns the same result. A segment starting 10 minutes before the shift opened → `accepted`, trimmed to the shift.
- **T2 (rejections):** segment on courier-3's shift → `rejected shift_not_open`; 7 decimals → `invalid_position`; decreasing offsets → `not_ordered`; `record.void` of a segment → `track_segment_not_voidable`.
- **T3:** `GET /shifts/positions/` (supervisor) → JOR-0277 at 20.9557, -89.607; `recorded_at` 23:07:43 later than the server received time 23:05:27 (device clock ahead; tolerated up to 300 s by design). Courier and promoter → 403.
- **T4:** `GET /shifts/{id}/track/` → 2 segments (3 positions and 1 position), `pending_review_count` 0. Courier and promoter → 403.
- **T5 (speed):** check at OVT-0026 → `accepted`; check at OVT-0006, 437 m away, seconds later → `in_review ovitrap_speed_anomaly` with `params {}` (`backend/ovitraps/capture.py:225-232`). Left pending in W30. The W30 detail shows the code only: no distance, time or speed.

## Lists, states and validations
- Positions `[offset_s, lat, lng, accuracy]`, at most 6 decimals, ordered offsets, at most 250 per segment; only for the sender's open shift; segments cannot be voided.
- Phone filter: drops imprecise fixes and jitter, one fix per heartbeat while still (`courier-track.test.ts`). Tracking stops on shift close, logout, revocation or a new owner.
- Speed lock: lock at `speed_lock_kmh`, unlock after `speed_unlock_seconds` of fresh fixes below the unlock speed; stale, missing or imprecise fixes never lock or unlock (`m-16.test.ts`).
- Server speed gate: implied speed between consecutive captures above `speed_lock_kmh` → review unless acknowledged (`capture.py:231`).

## Mid-flow failures

| Failure | Behaviour | Evidence |
|---|---|---|
| No network | segments queue and upload later with their UUIDs | `courier-track.test.ts`; T1 resend |
| Location permission denied | the shift is never blocked; a refused service is retried on foreground | `courier-track.test.ts` "denied location never blocks the shift…" |
| App killed / restarted | start stops a leftover service without a shift and resumes one with a shift | `courier-track.test.ts` "app start stops a leftover service…" |
| Logout or another user | tracking stops and the owner's points are flushed | `courier-track.test.ts` "logout, revocation or another owner stops tracking…" |

## Tests that prove it

| Layer | File | Command | Result 2026-12-07 |
|---|---|---|---|
| Mobile | `m-16.test.ts`, `courier-track.test.ts`, `track-day-lines.test.ts`, `safety-render-stability.test.ts` | `cd mobile && node --experimental-strip-types --test test/<file>` | 41/41 pass |
| Web | `src/operations/live/W28Page.test.tsx` (11), W29 incl. `src/operations/track/shift-track.test.tsx`, `track-model.test.ts` (17) | `cd web && npx vitest run <paths>` | pass (part of 154/154) |
| Backend | `test_tracks.py` | pytest in `wbflows-api-1`, DB `wbf_a`, `--reuse-db` | 52/52 pass (part of a 263/263 run) |

## Gaps found in this flow
- **FLD-21-G1:** `ovitrap_speed_anomaly` carries empty params (`backend/ovitraps/capture.py:231-232`), so the W30 reviewer cannot see distance, elapsed time or implied speed and must guess (T5). Blocks integral test: no. Production: yes for fair review decisions. Destination: backlog.
- **FLD-21-G2:** the P32 lock exists only on the phone: the server keeps no record of lock periods, and W28/W29 show no speed. The office cannot audit whether couriers rode while capturing. Blocks: no. Destination: owner question.
- **Phone (NO VERIFICADO, #431):** background tracking on the S24 with screen off, battery use, Samsung process killing; P32 lock and unlock at real speed; emergency call from the lock.

## Questions for the owner
- Do you need a record of speed locks (when, how long, top speed) in W29, or is the phone-only lock enough?

## Data left on `wbflows`
- JOR-0277 (courier-2) open on M-DEMO-03 with 2 track segments.
- OVT-0026 check (closed house) accepted; OVT-0006 check pending in W30 as `ovitrap_speed_anomaly`.
