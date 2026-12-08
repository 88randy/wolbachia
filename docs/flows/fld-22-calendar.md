# Flow FLD-22: calendar (P33) and worked-day map (P33b)

- **Roles:** courier (mobile tab "Calendario": P33 month grid and day list; P33b full-screen map of a worked day).
- **Goal:** the courier sees, offline, what they did and what is scheduled day by day: their own activity of the last 30 days (sent, in review, accepted, rejected, voided), the downloaded tasks up to the last scheduled date, and for a past day the GPS route and the points worked. Days follow the organization's time zone and epi week. P33 is read-only: no network call, no write.
- **Priority:** P3.
- **Status:** COMPLETO-RECORRIDO for the data the calendar consumes (bootstrap tasks and history for `demo-courier-4`: C1–C4) and COMPLETO-AUTO for the P33/P33b logic (node 47/47). On-device rendering, MapLibre lines and TalkBack are NOT VERIFIED (#431).

## Diagram

```mermaid
sequenceDiagram
  participant API as /api/v1
  participant M as Phone (SQLite: DayStore, history, outbox, track)
  actor C as Courier (P33 / P33b)
  M->>API: GET /field/bootstrap/ -> assignments[] kind task {date, action, is_completed}, history[], organization timezone + epi_week (/me)
  M->>API: POST /field/sync/ -> deltas (tasks, history decisions)
  C->>M: tab Calendario
  M->>M: CalendarService.read(): P29 history (entries + unscoped) + DayBundle tasks + org profile
  M-->>C: month grid from the epi-week start, markers (dot = activity, clock ring = pending)
  C->>M: pick a day -> task rows (today opens like P9) + activity rows (problems link to P28)
  C->>M: "Ver recorrido" -> P33b: TrackRecorder.linesForDay + worked points
```

## Steps

| # | Screen | Action | Endpoint | Effect | Next | Status · evidence |
|---|---|---|---|---|---|---|
| 1 | (background) | download tasks and history | `GET /field/bootstrap/` `assignments[]` (kind `task`), `history[]`; `/me` organization `timezone`, `epi_week` | local DayStore and history projection | 2 | COMPLETO-RECORRIDO (C1–C4) |
| 2 | P33 (`features/calendar/P33Screen.tsx`, tab `calendar` in `ui/BottomTabBar.tsx:27`) | open the month | none (`CalendarService.read()`, `features/calendar/service.ts`) | grid of today, the 29 previous days, the rest of the epi week and every date with a downloaded task | 3 | COMPLETO-AUTO (`calendar-domain.test.ts` "P33 window…", "P33 week start…"); NOT VERIFIED on device |
| 3 | P33 day list | pick a day | none | tasks first (only today's open P13/P14 like P9), then activity newest first; voided struck through; rejected / error / in review link to P28 | P28 / capture | COMPLETO-AUTO (`calendar-ui.test.ts` "P33 rows…", "P33 task rows…") |
| 4 | P33 status | read each status | none (`calendarStatus`, shared `ui/status-presentation.ts`) | task: done / scheduled / missed / unconfirmed; activity: pending, sent, in review, accepted ("Aceptado"), rejected, voided | — | COMPLETO-AUTO (`calendar-domain.test.ts` "P33 task status table…", "P33 history status table…", "#374…") |
| 5 | P33 "Ver recorrido" → P33b (`P33bScreen.tsx`) | see the day's route | none (`TrackRecorder.linesForDay`, one line per shift, owner only) | lines + worked points with final status; distance only with a fresh foreground fix | back | COMPLETO-AUTO (`calendar-map*.test.ts`, `track-day-lines.test.ts`); map NOT VERIFIED |

## Replay evidence (isolated stack `wbflows`, 2026-12-08)

Scripts outside git: `scratchpad/replay/b7/explore2.py`, `r2.py`, `r3.py`. Courier `demo-courier-4`; reads only.

- **C1:** bootstrap `assignments` → 1 `quadrant_assignment` + 34 `task` rows: 2026-12-07 check ×9 (1 completed), remove ×2 (completed); 2026-12-09 check ×2; 2026-12-10 check ×5; 2026-12-21 check ×16. P33 therefore lays out dates up to 2026-12-21 (two epi weeks ahead) as scheduled; only today's rows open a capture.
- **C2:** `history` → 61 rows: `lab_receipt` 29, `review_decision` 17, `supply_plan` 4, `supply_release` 3, `supply_receipt` 3, `shift_validation` 2, `supply_reconcile` 1, `supply_return` 1, `lab_discrepancy` 1; `source_status` accepted 6, in_review 15, rejected 2, none 38.
- **C3:** history from 2026-11-11, all 61 within the 30-day window on 2026-12-08.
- **C4:** organization `timezone America/Merida`, `epi_week iso` → the grid starts on Monday and days are keyed in Mérida time.
- P33/P33b make no API call; the GPS lines come from the phone's own track recorder (FLD-21).

## Lists, states and validations
- Window: today and the 29 previous days (`CALENDAR_WINDOW_DAYS`, within `LOCAL_RETENTION_MS`), the rest of the open epi week, and every date with a downloaded task; older days are disabled with the reason; a later empty day of the open week says "Sin tareas este día".
- Week start: `iso` or missing → Monday, `mmwr` → Sunday. An invalid zone uses the default zone. An unparsable device time is listed last on today and never marks the grid.
- Markers are shapes explained by the legend (not color alone); grid cells are at least 48 dp with a spoken label of date and counts.
- History unavailable: P29's notice with a link to P28; the day never claims "no activity".
- Scope: point events outside the current grant stay hidden (`calendar-store.test.ts` "P33 D1…").

## Mid-flow failures

| Failure | Behaviour | Evidence |
|---|---|---|
| No network | everything is local | README; `calendar-store.test.ts` |
| Read fails | the last view stays only for the same owner and session | `calendar-reads.test.ts` "P33 a failed read keeps the last view only for the same identity" |
| Access revoked | no private view survives a failed read | `calendar-reads.test.ts` "P33 revoke, then a failed read, leaves no private view" |
| Owner or session replaced while P33b loads | old owner's line hidden before the new read | `calendar-map-owner-lines.test.ts` |
| Midnight or app returns to foreground | re-read with the new organization date | `calendar-ui.test.ts` "P33 an open calendar re-reads once the organization's date changes (midnight)" |
| A void is rejected by the office | the original marker comes back | `calendar-map.test.ts` "P33b local void hides the original immediately, while a rejected void restores it" |

## Tests that prove it

| Layer | File | Command | Result 2026-12-08 |
|---|---|---|---|
| Mobile | `calendar-domain.test.ts` (10), `calendar-reads.test.ts` (3), `calendar-store.test.ts` (4), `calendar-ui.test.ts` (10), `calendar-map.test.ts` (7), `calendar-map-ui.test.ts` (2), `calendar-map-location.test.ts` (1), `calendar-map-owner-lines.test.ts` (1), `track-day-lines.test.ts` (3), `task-week.test.ts` (6) | node test runner (brief command) | 47/47 pass |
| Backend | bootstrap task and history producers: see FLD-03 (`test_scheduling_b_12.py`) and FLD-18 | — | not re-run here |
| Web | none (phone only) | — | — |

## Gaps found in this flow
- No defect found in the data or the phone logic.
- **FLD-22-G1:** P33 and P33b have no design board; their visuals follow S13 and S05 by analogy (`mobile/src/features/calendar/README.md`, "No design board exists for P33"). The homologation gate (CLAUDE.md lessons) cannot be applied to a screen without a reference. Blocks integral test: no. Production: no. Destination: #431 (checklist item: screenshot review of P33/P33b on the S24 against S13/S05).
- **Phone (NO VERIFICADO, #431):** month grid and day list on the S24, MapLibre route lines on P33b, the midnight re-read, TalkBack labels of the 48 dp cells, light/dark and 130 % text.

## Data left on `wbflows`
- None (reads only). Logins created ordinary device sessions for `demo-courier-4`.

## Questions for the owner
- Is 30 days of activity on the phone enough for couriers, or should P33 also offer older months from the server (today it says the phone does not keep them)?
