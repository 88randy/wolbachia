# SUP-02: today's shifts on a live map (W28)

- **Roles:** supervisor (W28 `/operations/live`, route guard `shift.read`; positions need `courier_track.read`). `docs/web-screens.md:64` also lists the coordinator, who has `courier_track.read` but no `shift.read` (SUP-02-G1). The courier side (track upload, speed lock) is [FLD-21](fld-21-track-speed-lock.md); shift open/close is [FLD-01](fld-01-open-shift.md) / [FLD-16](fld-16-close-shift.md).
- **Goal:** the supervisor sees every open shift of the day, the last known position of each courier, the shift track and the courier's tasks; a shift that closes leaves the list and the map.
- **Priority:** P2.
- **Status:** COMPLETO-RECORRIDO for the server and web path (S1–S9) with W28 Vitest green. The "dot disappears on close" step was not replayed (shift left open on purpose), it is proven by code + backend test. Phone track upload: see FLD-21.

## Diagram

```mermaid
sequenceDiagram
  actor C as Courier phone
  actor S as Supervisor (W28)
  participant API as API
  C->>API: POST /field/sync/ track.segment (every track_upload_interval_seconds)
  loop every 30 s
    S->>API: GET /shifts/?status=open&page_size=200
    S->>API: GET /shifts/positions/
    S->>API: GET /schedule/?week&courier&page&page_size=10
  end
  S->>API: GET /shifts/{id}/track/ (every 2 min, selected shift)
  S->>API: GET /quadrant-assignments/?page_size=200&ordering=code, GET /quadrants/?page_size=200
  Note over API: positions only for status=OPEN shifts; closing the shift drops the dot
```

## Steps

| # | Screen | Action | Endpoint | Effect | Next | Status · evidence |
|---|---|---|---|---|---|---|
| 1 | phone (P-track) | upload a track segment | `POST /field/sync/` `track.segment` | accepted, positions stored | W28 | COMPLETO-RECORRIDO (S1); phone see FLD-21 |
| 2 | W28 list | open screen | `GET /shifts/?status=open&page_size=200` (`web/src/operations/live/use-live-shifts.ts`) | 6 open shifts | map | COMPLETO-RECORRIDO (S2) + Vitest `W28Page.test.tsx` |
| 3 | W28 map | dots per courier | `GET /shifts/positions/` (`web/src/operations/track/track-queries.ts`) | 3 rows, JOR-0276 at 20.9772, -89.5787 | select | COMPLETO-RECORRIDO (S3) |
| 4 | W28 side panel | select shift | `GET /shifts/{id}/track/` | 1 segment, 3 positions, `pending_review 0` | tasks | COMPLETO-RECORRIDO (S4) + Vitest `shift-track.test.tsx`, `track-model.test.ts` |
| 5 | W28 | quadrant layer and assignment names | `GET /quadrant-assignments/?page_size=200&ordering=code`, `GET /quadrants/?page_size=200` | 9 + 9 | — | COMPLETO-RECORRIDO (S5) |
| 6 | W28 | stale-position hint | `GET /rule-parameters/track_upload_interval_seconds/` | 300 | — | COMPLETO-RECORRIDO (S6) |
| 7 | W28 tasks tab | courier's tasks | `GET /schedule/?week&courier&page&page_size=10` (`use-live-tasks.ts`) | 16 tasks | — | COMPLETO-RECORRIDO (S7) |
| 8 | W28 | shift closes | same polling | dot and row disappear | — | COMPLETO-AUTO (`shifts/views.py:40-133` filters `status=OPEN`; `test_tracks.py::test_positions_list_the_last_position_of_readable_open_shifts_only`); not replayed |

## Replay evidence (isolated stack `wbflows`, 2026-12-07)

Script `sup02.py` (scratchpad `replay/b4`). Courier `demo-courier-4`, shift JOR-0276 (M-DEMO-05).

- **S1:** `track.segment` accepted.
- **S2:** `status=open` → 6; `status=closed` → 271; `status=bogus` → 400.
- **S3–S7:** as in the table.
- **S8 roles:** `demo-coordinator` → `/shifts/` 403, positions 200, track 200; `demo-entomologist-2` → all 403; `demo-supervisor` (other center) → all 200; courier `GET /shifts/positions/` → 403.
- **Data left:** shift JOR-0276 of courier-4 still open with one track segment (used by SUP-09).

## Lists, states and validations
- **List:** one request of up to 200 open shifts, no paging (bounded by the day's shifts); status filter validated (400 on unknown). Tasks tab is server-paged (10).
- **States:** empty ("no open shifts") and error states in `W28Page.tsx`; 30 s refetch; positions older than the upload interval are shown as stale.
- **Access:** positions read writes a view receipt (`shifts/views.py`), personal location is behind `courier_track.read`.

## Mid-flow failures

| Failure | Behaviour | Evidence |
|---|---|---|
| No `courier_track.read` | positions 403, list still works | `test_tracks.py::test_without_courier_track_read_the_answer_is_403` |
| Network error during polling | error state, previous data kept by the query | Vitest `W28Page.test.tsx` |
| Phone offline | no new positions; dot goes stale | FLD-21; phone NO VERIFICADO |

## Tests that prove it

| Layer | File | Command | Result 2026-12-07 |
|---|---|---|---|
| Web | `src/operations/live/W28Page.test.tsx` (11), `src/operations/track/shift-track.test.tsx` (3), `track-model.test.ts` (2) | `cd web && npx vitest run src/operations/live src/operations/track src/operations/closure src/settings/incident-types src/quadrants src/scheduling/w27.test.tsx` | 19 files, 83 pass / 24 skipped (shared run) |
| Backend | `test_tracks.py`, `test_shift_api.py` | pytest in `wbflows-api-1`, DB `wbf_b`, `--reuse-db` | 267 pass, 1 env failure (shared run, see GEO-02) |

## Gaps found in this flow
- **SUP-02-G1:** `docs/web-screens.md:64` gives W28 to SUP and COO, but the coordinator has no `shift.read` (`backend/organizations/defaults.py:256-275`): the route is closed while positions/track answer 200. Blocks integral test: no. Production: depends on the owner. Destination: owner question, then #431 (roles matrix).
- **SUP-02-G2:** shift close → dot disappears was not replayed end to end (code + test only). Blocks: no / no. Destination: #431 checklist.
- **Phone (NO VERIFICADO, #431):** track upload cadence on the S24 (FLD-21).

## Questions for the owner
1. Should the coordinator see W28 (today: positions yes, the screen no)?
