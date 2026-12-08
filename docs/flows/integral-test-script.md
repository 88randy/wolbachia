# Integral test script (#431)

Step-by-step script for the pre-release acceptance pass of #431: the journeys on a full local stack with the Samsung S24 and the web, then security, accessibility and a backup/restore drill. For each step it says what the flows map already proved and what still needs a person.

Sources: the flow files in this folder ([README.md](README.md)), [gaps.md](gaps.md) sections 1 and 3, [drafts/431-checklist.md](drafts/431-checklist.md), the #431 comments (R7, #143, #138, #253, #9, #446, #371) and the journeys R1–R10 of `docs/web-screens.md`. Base of the map: master 4c6456d0, walked on the isolated stack `wbflows` on 2026-12-07.

## 1. Purpose and how to use it

- Walk the role sections in the run order of section 3. Write pass or fail per step in the #431 issue, with the step ID (for example `C-09 pass`).
- Every finding is fixed in its own small PR that references #431. Nits are dropped.
- "Proved" means COMPLETO-AUTO or COMPLETO-RECORRIDO in the flow file. A proved step still needs a person when the column "Human check" says so (phone hardware, visual, a11y, offline).
- A step with a blocking gap says "expect failure until <gap ID> is fixed". If the gap is already fixed when you run, the step must pass.
- Data codes (for example `M-DEMO-03`, `Q-MER-04`, `PERMIT-MER-04`) come from `seed_demo`. Codes that start with `WBF` exist only on `wbflows` and will not be on your stack.

| Status | Meaning |
|---|---|
| COMPLETO-AUTO | an automated test passes (file named in the flow) |
| COMPLETO-RECORRIDO | replayed on the API and/or walked in the browser on `wbflows` |
| PARCIAL | works in part; the flow file says what fails |
| ROTO | exists but fails |
| FALTANTE | missing in at least one app |
| NO VERIFICADO | read in code only, or needs the physical phone |

Column abbreviations in the tables: "Proved by" names the replay IDs of the flow file (R1, S2…) and the main test file; "Human check" is what a person must still confirm; "Gap" is the blocking gap ID, or "—".

## 2. Before you start

### Environment
- [ ] Full stack from master **after** the milestone merge of `develop` (must include 10b204f7, the release-points fix). On master 4c6456d0, REL-04 and GEO-03 return 500.
- [ ] `docker compose up` with API, worker **and Celery beat**. Warn the testers: the first beat run escalates every overdue seed incident at once (SUP-07-G2).
- [ ] After the merge, rebuild the web and API containers (`docker compose up -d --build web api worker`, never `down -v`) and open one screen yourself before the testers start (CLAUDE.md lesson on stale containers).
- [ ] Compose Postgres on its own port from 55560 up, never 5432.
- [ ] Samsung S24 with the internal APK built from the same master commit; adb over Wi-Fi (`adb connect <phone-ip>:<port>`), `adb reverse` of the API port, server address set in P1 "Configurar servidor".
- [ ] Browser at 1440 and 1024 px, light and dark theme available, a screen reader for the a11y spot checks.
- [ ] Leave the stack running overnight between day 1 and day 2 (overnight tasks, lab draws, ADM-07-G6).

### Seed
- [ ] `uv run python manage.py seed_demo` on the empty stack database. A rerun finds rows by code and creates nothing twice.

### Prerequisites (gaps.md section 3)
- [ ] Incident type `review-followup` created in W64 (SUP-01-G1, SUP-08-G4). Without it W30 "Open incident" fails.
- [ ] Incident type for lot breaches with `blocker_kinds = ["lot_dispatch"]`, only after INV-03-G1 is fixed.
- [ ] Support contact filled in W68 (FLD-25-G2).
- [ ] Intervention types loaded in W63 (SUP-06-G4).
- [ ] Lab QA policy and a verified `independent_qa` method (LAB-02-G3, LAB-04-G2, LAB-11-G3). API step or seed: there is no screen.
- [ ] Lab reception incident policy (LAB-01-G1). API step or seed: there is no screen.
- [ ] Portal threshold decided by the owner, or more demo data (POR-01-G1). With k = 10 the portal shows no non-zero figure.
- [ ] W27 risk import for the week, **before** W26 "Armar la semana" (SUP-05-G1, SUP-04-G2).
- [ ] Two W18 condition readings for the day at origin and destination, before releasing or receiving a biological lot (FLD-02-G3, FLD-10-G4, INV-07-G2).
- [ ] Location flag (insecticide-free) set to true in W11 on the location of the biological lot (INV-04 note).
- [ ] Free printed OVT labels from W19, and a free point or a `place` task (FLD-04-G2, FLD-04-G3, FLD-06-G1).
- [ ] Use `M-DEMO-06` for the fuel step (FLD-12-G3); reserve one motorcycle for the severe check (FLD-01-G3).
- [ ] One courier with a single-center grant, edited in W48/W65 (FLD-20-G3).
- [ ] A second organization and one user with membership in both, created on the platform screens (ACC-01-G2).
- [ ] Synthetic RFC on one test person and one live transfer grant, only after #18 (KMS keys) and #120 (RFC field) (REG-01-G3, PEO-02-G2).
- [ ] One UIEB shipment, only after PEO-05-G2 (ACC-08-G3).
- [ ] Piece-tracked paddle supply, only if paddle reuse is in the run (LAB-05-G2; owner question first).
- [ ] `merida.pmtiles` downloaded on the S24; keep `departure_requires_offline_map = 0` (FLD-03-G1, GEO-04-G1).
- [ ] Skip the download step of R10: W71 does not exist (POR-02-G1). The W70 CSV is the only export.
- [ ] Order rules: FLD-16 before INV-10 (INV-10-G1); W72 export after the LAB-04 recount on the same bags (LAB-03-G2); recount draws and bag disposals only after the lab day closes, so next day (LAB-04-G4, LAB-07-G1); at most 10 exports per hour (REG-01-G5); the first check of a fresh shift lands in review because of the seed history (PILOT-3).

### Users per role
Passwords come from the operator at the start of the run. They are never written in this file, the issue or a PR.

| Role | Username | Used in |
|---|---|---|
| Courier | `demo-courier-1` (main day), `demo-courier-2` (lost phone), `demo-courier-3`…`demo-courier-6` (reassignments, second phone) | section 3.1 |
| Supervisor | `demo-supervisor`, `demo-supervisor-2` (stale-revision checks) | 3.2 |
| Coordinator | `demo-coordinator` | 3.3 |
| Warehouse | `demo-warehouse` | 3.4 |
| Entomologist | `demo-entomologist`, `demo-entomologist-2` (blind QA, recount) | 3.5 |
| Promoter | `demo-promoter` | 3.6 |
| Regulatory | `demo-regulatory` | 3.7 |
| Admin | `demo-admin` | 3.8 |
| Platform admin | `demo-platform` | 3.8 |
| Government | `demo-government` | 3.9 |

### Defects that must be fixed first, or the step fails (gaps.md section 1)
| Gap | Effect on this script | Steps |
|---|---|---|
| FLT-03-G1 | W30 cannot discard a severe motorcycle hold (409 `safety_disposition_required`) | S-08 |
| SUP-07-G1, ACC-09-G1, PEO-03-G2, PEO-04-G4, ADM-07-G1 | incident and training notices never reach the web or phone inbox | S-12, S-20, K-09, AD-14, AD-15 |
| ACC-02-G1, ADM-07-G3 | W48 users get no `User.email`: no password reset, no critical email | AD-01, AD-03 |
| INV-03-G1, INV-01-G1 | a breached lot can never be released | WH-01, WH-04 |
| INV-11-G1, LAB-07-G3 | every biological write-off and bag disposal fails with 409 `supply_evidence_required` | WH-08, EN-09 |
| INV-07-G1, INV-08-G2 | an unknown label at reception creates a discrepancy that never closes (only if scanned) | S-15, S-16 |
| LAB-02-G1, DSH-01-G1 | blind QA hides other authors' counts: two entomologists see different W35/W53 totals | EN-04, EN-12 |
| LAB-04-G1, LAB-05-G1, LAB-06-G2, LAB-11-G1 | no W36 recount entry or adjudication, no W37 actions, no W38 create, no lab configuration screens | EN-07, EN-14, EN-15 |
| REG-01-G1, REG-03-G1 | W57 never sends `purpose`: no export carries an RFC | RG-04, RG-06 |
| PEO-02-G1, PEO-01-G2 | the RFC cannot be entered from the web | AD-04 |
| PEO-02-G2 | no KMS keys: RFC write and reveal answer 503 | AD-04 |
| PEO-05-G2, LAB-06-G1 | `material_request.*` and `shipment.create/void` are in no profile and cannot be granted | EN-14, EN-15, RG-10 |
| FLD-19-G1 | the courier cannot read own certificates or evaluations (P30 403) | C-27 |
| Role matrix (20 IDs, see gaps.md) | default profiles do not match `docs/web-screens.md` (coordinator, warehouse, regulatory, entomologist) | K-03, K-05…K-08, WH-10, WH-11, EN-12, EN-16, RG-02, RG-09, RG-10 |
| COM-01-G1 | W52 cannot link a complaint to an incident | PR-02 |
| INV-05-G2, INV-06-G2 | a W19 lot label reads "No reconocido" in the W12 scan | WH-06 |
| FLD-04-G2, FLD-06-G1 | no free printed OVT labels in the seed (setup step above) | C-10, C-11 |
| POR-01-G1, ADM-03-G3 | k = 10 hides every demo figure on the portal and the institution API | PO-01, PO-02, AD-11 |
| ADM-06-G2 | a new organization lacks incident types, lab policies, bands and quadrants, and nothing says so | AD-18 |

Not a gap, but not on master: phone sign-out (ACC-04, branch `develop-mobile-logout`) and app update (FLD-24, #146).

## 3. Steps per role

Run order across roles:
1. **Day 0, setup:** section 2 prerequisites → AD-07, AD-09, AD-10, AD-13 → EN-01 → S-04 → WH-02, WH-03, WH-05, WH-06 → S-15, S-16 → WH-07 → RG-01, RG-02 (as admin) → AD-16.
2. **Day 1, field day:** C-01…C-24 on the phone, with S-05, S-06, S-08…S-10, S-12 and S-14 on the web while the courier works; then S-11 with C-25, S-17, EN-02…EN-06, EN-10, EN-11 and the dashboards.
3. **Day 1, office and admin:** the rest of 3.2–3.9.
4. **Day 2:** EN-07 (recount draw), EN-08 (W72 export), EN-09 (disposal), AD-07 phone refresh at the new parameter's start, overnight tasks (ADM-07-G6).

### 3.1 Courier (phone, `demo-courier-1` unless stated)

| # | Step | Expected result | Flow | Proved by | Human check | Gap |
|---|---|---|---|---|---|---|
| C-01 | P1: sign in | home with catalog, rules and assignment downloaded | [ACC-03](acc-03-phone-sign-in.md) | R1–R3; `auth-controller.test.ts` | rendering, SQLCipher open, Keystore, sign-in time (#211) | — |
| C-02 | P2: create PIN, wait for idle lock, unlock with PIN and biometrics | locks after the rule's idle minutes; unlocks | [ACC-03](acc-03-phone-sign-in.md) | `local-unlock.test.ts`, `idle-lock.test.ts` | Class 3 biometrics, PIN keypad, TalkBack | — |
| C-03 | P9: open the day plan | today's tasks plus overdue of the epi week, next task, risk badge | [FLD-03](fld-03-day-plan.md) | D2, D6; `day-plan.test.ts` | rendering, TalkBack, 130 % text | — |
| C-04 | P10: open the map, locate me, open external navigation | points and quadrant outlines on offline tiles | [FLD-03](fld-03-day-plan.md), [GEO-04](geo-04-offline-tiles.md) | D3, M1; map node tests | tile download, offline render, airplane mode, camera framing, navigation app | — (keep the departure rule off) |
| C-05 | P8: receive the WH-07 delivery: count lines, draw signature | receipt accepted; W15/W16 show it | [FLD-02](fld-02-supply-receipt.md), [INV-09](inv-09-courier-assignment.md) | S3–S6; `m-05*.test.ts` | lot QR camera, signature pad, upload on mobile data | — |
| C-06 | P11: scan a printed W19 lot label, then a wrong code | P12 shows the lot; P21 explains the invalid code | [FLD-09](fld-09-supply-detail-invalid-code.md) | P0–P3; `m-07*.test.ts` | camera, torch, vibration, TalkBack, 130 %, both themes | — |
| C-07 | P3–P7: open the shift: scan motorcycle QR, checklist, odometer photo, depart | `shift.open` accepted; W28 shows the courier | [FLD-01](fld-01-open-shift.md) | R1–R6; `m-04.test.ts` | motorcycle QR, odometer camera, checklist layout | — |
| C-08 | P3–P7 on the reserved motorcycle: mark one check severe | opening queued, departure refused, W30 item; other couriers see the motorcycle held | [FLT-03](flt-03-services-safety-hold.md) | H1, J1; `m-04.test.ts` | shift banner and held motorcycle on the phone (FLT-03-G4) | — |
| C-09 | P11 → P14: scan OVT code, answer finding, paddle, eggs Yes/No, bag, confirm | first check of the shift lands in review (PILOT-3); later checks accepted | [ovitrap-check](ovitrap-check.md) | R1–R5; `m-08.test.ts` | count taps and scans: 15 taps + 2 scans, the shortest capture (#9); camera, GPS | — |
| C-10 | P13: place an ovitrap with a typed OVT code from the label pool | placement accepted; W4 shows the point | [FLD-04](fld-04-place-ovitrap.md) | P2–P6; `ovitrap-place-label.test.ts` | label scan, photo, GPS accuracy | expect failure of the typed-code path until FLD-04-G2 is set up |
| C-11 | P15: replace a damaged ovitrap | lineage old → new on W4 | [FLD-06](fld-06-replace-ovitrap.md) | R2, R5, R6; `m-09.test.ts` | label scan, photo, GPS | FLD-06-G1 (typed code, as C-10) |
| C-12 | P16: propose a relocation with photo and GPS | W31 item; outcome back on the phone after S-10 | [FLD-07](fld-07-relocate-ovitrap.md) | L2–L9; `m-09.test.ts` | camera, GPS, "suggest relocation" banner after 2 closed-house weeks | — |
| C-13 | P17: remove one ovitrap recovered, one "No, no estaba" (#138) | both accepted; the unrecovered one appears in W33 "Resolve" only | [FLD-08](fld-08-remove-ovitrap.md) | M2–M8; `m-09.test.ts` | recovered/not-recovered sheet, camera, GPS | — (FLD-08-G1: nobody is notified, production only) |
| C-14 | P18/P19: record the release planned in AD-16 | accepted, or review for transit; W46 shows it | [FLD-10](fld-10-record-release.md) | E6–E13; `m-10.test.ts` | sachet counter, GPS ≤ 15 m inside the polygon, photo; training gate (PEO-03 step 7) | — (needs the release-points fix on master) |
| C-15 | P20: collect a Wolbachia sample | accepted; lab reminder clears after EN-10 | [FLD-11](fld-11-sample-collect.md) | S0, C2, C4; `m-10-samples.test.ts` | camera, GPS, reminder clearing | — |
| C-16 | P22: fuel load on `M-DEMO-06` with receipt photo | accepted; W21 fuel tab lists it | [FLD-12](fld-12-fuel-load.md) | F2, F7; `fuel-ui.test.ts` | receipt camera and retake | — (FLD-12-G1: W21 cannot open the photo) |
| C-17 | P23: report an incident with a photo, then reply in the thread | I-code with deadline; W6/W7 show it; reply in the W7 timeline | [FLD-13](fld-13-phone-incident.md) | R1–R8; `m-12.test.ts` | camera, photo upload, TalkBack, new type after the W64 change (SUP-08) | — |
| C-18 | P24: emergency with the shift open: dial, save the accident | critical incident, in-app and email notices to supervisor and coordinator | [FLD-14](fld-14-emergency.md) | A1–A6; `incident-ui.test.ts` | dialer, lock-screen surface, GPS preload | — |
| C-19 | P24: save an accident before opening a shift (second courier) | becomes an incident | [FLD-14](fld-14-emergency.md) | A3, A8, A9 | — | expect failure until FLD-14-G1 is fixed (stays in review, no incident) |
| C-20 | P25: register a community activity | accepted; W52 lists it | [FLD-15](fld-15-community-activity.md) | C1–C3; `m-13.test.ts` | form and incident link | — |
| C-21 | Home → "Change motorcycle": reason, odometers, picker, checklist; then a breakdown report | W29 and W21 show both uses; single-center courier cannot take another center's motorcycle | [FLD-20](fld-20-motorcycle-change.md) | X2–X6; `motorcycle-change.test.ts` | picker, checklist, breakdown report | — (needs the single-center courier) |
| C-22 | Ride above 10 km/h, then stop | P32 locks capture, emergency call stays; unlocks after 5 s below the limit; W28 dot moves | [FLD-21](fld-21-track-speed-lock.md) | T1–T5; `m-16.test.ts`, `courier-track.test.ts` | real speed, screen off, Samsung process kill, battery over an 8 h shift with `adb batterystats` (#371) | — |
| C-23 | Airplane mode mid-day: capture 3 events, force-stop the app, reconnect | events kept, sent once, in capture order; 429 `sync_in_progress` handled calmly | [FLD-23](fld-23-offline-sync.md) | S1–S8; `sync-pass.test.ts`, `sync-engine.test.ts` | radio loss mid-request, force-stop while sending, Doze, SQLCipher reopen, expired token | — |
| C-24 | P26/P27: close the shift with supplies still in hand | close accepted with a non-zero difference and one discrepancy (#143) | [FLD-16](fld-16-close-shift.md) | C1–C4; `m-14.test.ts` | native location stop, shrinkage photo, 130 % text | — |
| C-25 | P28: open the "Observe" notice of S-11, write the reply | reply reaches W29; a late reply after approval is handled | [FLD-17](fld-17-validate-shift.md) | V7–V12; `notices-444.test.ts` | rendering, keyboard, TalkBack (FLD-17-G3) | — |
| C-26 | P29: read own history; repeat a check in the same week and correct it | void + replacement accepted; W4 shows the struck-through row | [FLD-18](fld-18-void-correct.md) | F1–F7; `m-08.test.ts`, `history-domain.test.ts` | P29 rendering and search, correction wizard | — (FLD-18-G1: only checks and lifecycle are correctable; owner question) |
| C-27 | Help → P30: refresh own trainings and evaluations | cards show the AD-14 certificate and AD-15 score | [FLD-19](fld-19-phone-training.md) | T4–T6 | online and offline refresh, dark, 130 %, TalkBack | expect failure until FLD-19-G1 is fixed (403, "requires authorization") |
| C-28 | P31: language, dark mode, text size, support contact, tech info, PIN lock | settings apply app-wide; support contact from W68 | [FLD-25](fld-25-phone-settings.md) | S1, S2; `settings-*.test.ts` | dark and large text across screens, lock → PIN unlock | — (update state says "unavailable" until #146) |
| C-29 | P33 / P33b: open the month, a day, "Ver recorrido" | statuses per day, day route on the map | [FLD-22](fld-22-calendar.md) | C1–C4; `calendar-*.test.ts` | compare with S13/S05 (no board, FLD-22-G1), MapLibre lines, midnight re-read | — |
| C-30 | P31: sign out with pending events, then offline | events sent first; offline guard explains; back to P1 | [ACC-04](acc-04-phone-sign-out.md) | server only (`auth/logout`) | the whole step | expect failure until `develop-mobile-logout` is merged |
| C-31 | `demo-courier-2` after AD-05: next action, then sign in again | "session closed" screen, one final upload, sign-in works again | [ACC-05](acc-05-lost-phone.md) | R4–R12; `session-end.test.ts` | P1 session-closed screen, real final upload | — (ACC-05-G1: no web device block, #146) |
| C-32 | After RG-03: try a release on the suspended permit | P19 lists the suspension, no Save; P28 notice | [REL-03](rel-03-suspend-permit.md) | S8, S9, S12; `release-domain` tests | P19 and P28 rendering | — |
| C-33 | App update from the server | new version offered; below minimum blocked | [FLD-24](fld-24-app-update.md) | — | — | expect failure until FLD-24-G1 is fixed (#146); skip |

### 3.2 Supervisor (web, `demo-supervisor`)

| # | Step | Expected result | Flow | Proved by | Human check | Gap |
|---|---|---|---|---|---|---|
| S-01 | W1: sign in, wrong password 6 times on a test user, sign out | lockout 429 after 5; sign-out ends the session | [ACC-01](acc-01-web-sign-in.md) | R1–R7; `LoginPage.test.tsx` | a11y spot check of W1 (section 6) | — |
| S-02 | W2: home strip and "needs your attention" | card figures equal the lists they open | [ACC-07](acc-07-home.md) | H1–H13 | visual (only 2 Vitest); only incidents listed (ACC-07-G1) | — |
| S-03 | W25: move a quadrant to another courier and back; stale revision from `demo-supervisor-2` | move saved; 409 on the stale one; phone gets the delta | [SUP-03](sup-03-quadrant-assignment.md) | A1–B7; `w25.test.tsx` | a11y spot check of W25; P9/P10 after the move | — (SUP-03-G1: pending tasks do not move) |
| S-04 | W26: "Armar la semana" after EN-01, then "Reassign pending" of 3 tasks | tasks carry a risk category; phones get the change | [SUP-04](sup-04-weekly-schedule.md), [FLD-03](fld-03-day-plan.md) | W1–W10, D4–D6; `w26.test.tsx` | P9 after the bulk move | — |
| S-05 | W28: watch the open shifts during C-07…C-24 | one dot per courier, stale hint, tasks tab; dot disappears after C-24 | [SUP-02](sup-02-live-shifts.md), [FLD-21](fld-21-track-speed-lock.md) | S1–S7, T3; `W28Page.test.tsx` | dot disappears on close (not replayed, SUP-02-G2) | — |
| S-06 | W30: accept the C-09 review item with a reason; accept again | 201, then 409 `review_conflict`; W4 shows the reading | [ovitrap-check](ovitrap-check.md), [SUP-01](sup-01-review-queue.md) | R4, Q2–Q8; `reviews.test.tsx` | — | — |
| S-07 | W30: void one item; "Open incident" on another | void with reason; follow-up incident created | [SUP-01](sup-01-review-queue.md) | Q5b–Q7 | courier sees the outcome in P28 | — (needs `review-followup`) |
| S-08 | W30: discard the C-08 severe motorcycle item as a false alarm | hold discarded | [FLT-03](flt-03-services-safety-hold.md) | L1 | — | expect failure until FLT-03-G1 is fixed |
| S-09 | W30 accept the severe item → W21 register inspection → clear fault with evidence | motorcycle usable again | [FLT-03](flt-03-services-safety-hold.md) | L3, L7, N2–N12 | phone shows it released | — |
| S-10 | W31: reject one C-12 proposal, approve another (R7) | rejection creates a next-day task; approval moves the point | [FLD-07](fld-07-relocate-ovitrap.md) | L4–L9; `relocations.test.tsx` | — | — |
| S-11 | W29: open the closed shift, "Observe" with reason; after C-25, approve (R7) | courier gets the notice; reply visible; approval with reason | [FLD-17](fld-17-validate-shift.md) | V1–V12; `W29Page.test.tsx` | checklist answers not shown (FLD-01-G2) | — |
| S-12 | W6/W7: open the C-17 incident, comment, reassign, raise severity, close with photo; void a mistaken one (R6) | each action recorded; close needs evidence; overdue case escalated | [SUP-07](sup-07-incidents.md), [FLD-13](fld-13-phone-incident.md) | T1–T11, E1–E5; `incidents.test.tsx` | escalation notice in the bell | expect no escalation notice until SUP-07-G1 is fixed |
| S-13 | W33: close a quadrant: readiness, plan removals, resolve C-13, close | quadrant closed; phone gets remove tasks | [SUP-09](sup-09-quadrant-closure.md) | C1–F5; `w-33*.test.tsx` | remove tasks on P10, closed state on the phone | — (SUP-09-G1: a later version silently reopens it, production) |
| S-14 | Ctrl+K: search an OVT code, a bag and an incident; open W4 | palette jumps to each record; W4 timeline pages | [ACC-08](acc-08-search-record.md) | S1–S17, W4-1–W4-19 | — | — |
| S-15 | W13: receive the WH-06 transfer: scan, mark 3 missing with photo, sign (R1) | received stock credited; discrepancy opened | [INV-07](inv-07-reception.md) | R1–R4, E2; reception Vitest | W13 camera scan on real hardware | do not scan an unknown label: expect a discrepancy that never closes until INV-07-G1 is fixed |
| S-16 | W14: close the discrepancy with `ack_missing` and a reason (R1 "close D-0042") | closed; hold released | [INV-08](inv-08-discrepancies.md) | G2–G3; `discrepancy.test.tsx` | — | — |
| S-17 | W16: accept the C-24 return with signature; justify a non-zero difference | return accepted; justification linked | [INV-10](inv-10-reconciliation.md), [FLD-16](fld-16-close-shift.md) | C5–C7, B1–B5; `reconciliation.test.tsx` | — | — (run after C-24) |
| S-18 | W21: read `M-DEMO-06` fuel and uses tabs | C-16 load and C-21 uses listed | [FLD-12](fld-12-fuel-load.md), [FLT-01](flt-01-motorcycles.md) | F7, X6; fleet Vitest | receipt photo cannot be opened (FLD-12-G1) | — |
| S-19 | W55: pick period and center, open a figure | 7 figures with source lists | [DSH-03](dsh-03-operations-dashboard.md) | O1, S1; W55 Vitest | supply and sync show "no source" (DSH-03-G1) | — |
| S-20 | Bell and W5: read, mark all read, preferences | notices for field events listed | [ACC-09](acc-09-notifications.md) | N1–N14, P1–P6; `w-08.test.tsx` | — | expect no incident or training notices until SUP-07-G1 is fixed |
| S-21 | W32: register an intervention | saved with type and blocks | [SUP-06](sup-06-interventions.md) | I1–I23 | the whole screen (no Vitest, SUP-06-G5) | — (SUP-06-G1: no void, duplicates on double submit) |

### 3.3 Coordinator (web, `demo-coordinator`)

| # | Step | Expected result | Flow | Proved by | Human check | Gap |
|---|---|---|---|---|---|---|
| K-01 | W23/W24: new version of a quadrant, resolve points left outside, add a block with 4 points (R2) | version published; 50 m warning between points | [GEO-02](geo-02-quadrant-version.md) | G1–G18 (API) | the editor screens (24 Vitest cases skipped, GEO-02-G4) | — (GEO-02-G1: no overlap check) |
| K-02 | W23 editor: load, add and move a release point | release points layer shown | [GEO-03](geo-03-map-editor.md) | E1–E8 | the editor (no tests) | expect failure until 10b204f7 is on master |
| K-03 | W45: plan a release for a courier | task reaches the phone | [REL-04](rel-04-plan-release.md) | L2–M5 (as admin) | — | expect 403 until the role matrix is fixed (REL-04-G2, FLD-10-G1); use AD-16 |
| K-04 | W46: list, map, "in review" link, record by code (R5) | releases listed; link counts pending items | [REL-06](rel-06-release-records.md) | R1–R4; `release-code-route.test.tsx` | list and map (no Vitest) | — (REL-06-G1: link counts decided items too) |
| K-05 | W28: open | live shifts | [SUP-02](sup-02-live-shifts.md) | — | — | expect failure until SUP-02-G1 (role matrix) |
| K-06 | W53: from a block index to the bag in ≤ 5 clicks (R8) | count reached | [DSH-01](dsh-01-entomology-dashboard.md) | D1–D3 | count the clicks | expect 403 at the count until DSH-01-G2 (role matrix); walk R8 as admin |
| K-07 | W54: open | prevalence | [DSH-02](dsh-02-prevalence.md) | — | — | expect 403 until DSH-02-G1 (role matrix) |
| K-08 | W55/W56: compare centers | figures per center | [DSH-03](dsh-03-operations-dashboard.md), [DSH-04](dsh-04-comparison.md) | D1–D7 | — | expect "—" on most metrics until DSH-03-G5, DSH-04-G1 |
| K-09 | W6: see the escalated critical case (R6) | "Escalated to coordinator" | [SUP-07](sup-07-incidents.md) | E1, E2 | bell notice | expect no notice until SUP-07-G1 |

### 3.4 Warehouse (web, `demo-warehouse`)

| # | Step | Expected result | Flow | Proved by | Human check | Gap |
|---|---|---|---|---|---|---|
| WH-01 | W8: create a biological supply with protocol and incident type | supply saved | [INV-01](inv-01-supply-catalog.md) | S1–S6; W8 Vitest | — | INV-01-G1: the chooser offers types that never qualify |
| WH-02 | W10: new biological lot with location and quantity, complete biology (R1) | draft, then available after WH-03 | [INV-02](inv-02-lots.md) | M0–M5; W10 Vitest | never save a center-only draft (INV-02-G1) | — |
| WH-03 | W18: two condition readings (0–12 h, 12–24 h) | lot available; W9 filter shows it | [INV-03](inv-03-lot-conditions.md) | C2–C5, C9; W18 Vitest | — | — |
| WH-04 | W18: out-of-range reading on a spare lot, then try to release it | breach incident; closing it releases the lot | [INV-03](inv-03-lot-conditions.md) | C6 | — | expect failure until INV-03-G1 is fixed (lot stays blocked) |
| WH-05 | W19: print the lot labels (R1) | labels at real size | [INV-05](inv-05-labels.md) | M5, L6; `labels.test.tsx` | physical print, size, scan with C-06 and S-15 | — (INV-05-G3: some kinds 403) |
| WH-06 | W12: transfer to a center: scan the printed QR, sign, dispatch (R1) | in transit | [INV-06](inv-06-transfer-dispatch.md) | T1–T4f | — | expect "No reconocido" on the QR until INV-05-G2 (#454); pick from the list |
| WH-07 | W15: plan for tomorrow, revise, release without signature; cancel a second one | phone gets the release; the cancelled one disappears from P8 | [INV-09](inv-09-courier-assignment.md), [FLD-02](fld-02-supply-receipt.md) | A1–A9, S1–S2 | P8 list after the cancel | — |
| WH-08 | W17: write off a biological lot with RPBI receipt | write-off executed | [INV-11](inv-11-write-offs.md) | W3, Z1–Z4, Y1–Y6 | — | expect 409 until INV-11-G1 is fixed (plain lots work) |
| WH-09 | W11: create a location, set the flag, read stock | location with stock links | [INV-04](inv-04-locations.md) | L0–S4; W11 Vitest | map view in the browser | — |
| WH-10 | W47: register devices in bulk | devices listed | [REL-05](rel-05-release-devices.md) | R1–R14 | list and status dialog (no Vitest) | expect 403 for the warehouse until REL-05-G1 (role matrix); use admin |
| WH-11 | W14: close a discrepancy | closed | [INV-08](inv-08-discrepancies.md) | D3 | — | expect 403 until INV-08-G1 (role matrix); the supervisor closes in S-16 |

### 3.5 Entomologist and lab (web, `demo-entomologist`)

| # | Step | Expected result | Flow | Proved by | Human check | Gap |
|---|---|---|---|---|---|---|
| EN-01 | W27: download template, upload, preview, apply the week's risk import | categories stored; phone delta | [SUP-05](sup-05-risk-import.md) | K0–K12; `w-27.test.tsx` | risk badge on P10 | — |
| EN-02 | W34: scan the day's bags (R3: 20 bags), receive a no-paddle reading | bags received | [LAB-01](lab-01-bag-reception.md) | R1–R6; `reception.test.tsx` | scanner speed, keyboard-only | — |
| EN-03 | W34 expected view: mark one missing with a reason | lab incident visible in W6/W7 | [LAB-01](lab-01-bag-reception.md) | R5, R9–R11 | — | — (needs the reception policy) |
| EN-04 | W35: count with keyboard and scanner; confirm an implausible count (> 1000); repeat as `demo-entomologist-2` | Enter saves and moves to the next bag; both see the same totals | [LAB-02](lab-02-egg-count.md) | C1–C9; W35 Vitest | a11y spot check of W35 (keyboard and scanner first) | expect different totals per entomologist until LAB-02-G1 is decided |
| EN-05 | W35 history: "Correct" a count | void with reason + replacement | [LAB-02](lab-02-egg-count.md) | C6, C7 (API) | — | expect admin only until LAB-02-G2 (role matrix) |
| EN-06 | W35 annotate: upload a photo, mark eggs, save | annotated count saved | [LAB-03](lab-03-photo-annotation.md) | A1–A6; annotation Vitest | canvas with mouse and keyboard | — |
| EN-07 | Day 2, W36: claim the drawn recount, enter it, adjudicate (R3) | count and recount side by side | [LAB-04](lab-04-recounts.md) | R0–R11 (API) | — | expect failure after the claim until LAB-04-G1 is fixed |
| EN-08 | Day 2, W72 as admin: COCO and YOLO export after EN-07 | ZIP downloads with checksum | [LAB-03](lab-03-photo-annotation.md) | X1–X7; W72 Vitest | — | — (admin only, LAB-03-G1) |
| EN-09 | Day 2, W39: dispose of a counted bag with RPBI photo | disposal executed | [LAB-07](lab-07-lab-write-offs.md) | D0, D10, D15 | blocker text translated (LAB-07-G2) | expect 409 until INV-11-G1 / LAB-07-G3 are fixed |
| EN-10 | W40: receive the C-15 sample, record a result | phone reminder clears; W54 counts it | [FLD-11](fld-11-sample-collect.md) | W1–W3, C4 | the W40 screen (no Vitest) | — |
| EN-11 | `/lab/pcr`: new batch, ship, receive, CSV results, PDF report, close | batch closed with results | [LAB-08](lab-08-wolbachia-results.md) | P0–Q16 | the five PCR screens (no Vitest) | — |
| EN-12 | W53: week, filters, block side panel, count (R8) | drill-down to the bag | [DSH-01](dsh-01-entomology-dashboard.md) | E1–D4; `W53Page.test.tsx` | a11y spot check of W53 | expect 403 on blocks until DSH-01-G2 (role matrix) |
| EN-13 | W54: period, granularity, cohort drill-down | figure, series, cohort | [DSH-02](dsh-02-prevalence.md) | P1, P2, S1, S2; `W54Page.test.tsx` | a11y spot check of W54 | — |
| EN-14 | W38: create a UIEB shipment, Annex VI preview, RFC column empty (R4) | shipment with Annex VI | [LAB-06](lab-06-uieb-shipment.md) | U1–U4 (list only) | — | expect failure until PEO-05-G2 and LAB-06-G2 are fixed (403, no create screen) |
| EN-15 | W37, W41, W42, lab configuration | — | [LAB-05](lab-05-paddle-reuse.md), [LAB-09](lab-09-material-requests.md), [LAB-10](lab-10-larval-studies.md), [LAB-11](lab-11-lab-configuration.md) | API only | — | FALTANTE: skip (LAB-05-G1, LAB-09-G2, #457, LAB-11-G1) |
| EN-16 | W22: quadrant map with layers | map with blocks and points | [GEO-01](geo-01-quadrant-map.md) | R1–R4 (supervisor) | base map source (GEO-01-G1, #18) | expect 403 until GEO-01-G2 (role matrix) |

### 3.6 Promoter (web, `demo-promoter`)

| # | Step | Expected result | Flow | Proved by | Human check | Gap |
|---|---|---|---|---|---|---|
| PR-01 | W52: new activity, filter by zone and type, void one with reason | listed with totals; void struck through | [COM-01](com-01-community.md), [FLD-15](fld-15-community-activity.md) | C1–C7 (API) | the whole screen (no Vitest, COM-01-G3) | — |
| PR-02 | W52: link a complaint to an incident | link saved | [COM-01](com-01-community.md) | C5 (API, admin) | — | expect failure until COM-01-G1 is fixed |

### 3.7 Regulatory (web, `demo-regulatory`)

| # | Step | Expected result | Flow | Proved by | Human check | Gap |
|---|---|---|---|---|---|---|
| RG-01 | W43: first permit type from the empty state (R5) | type with GPS requirement | [REL-02](rel-02-permits.md) | P1–P3; `w-27.test.tsx` | — | — |
| RG-02 | W44: new permit with the official document (R5) | permit listed on table and map | [REL-02](rel-02-permits.md) | P5–P11 (as admin) | — | expect failure for regulatory until REL-02-G1 (role matrix); do it as admin |
| RG-03 | W45/W27: "Suspend now" with reason (R5) | permit blocked; couriers notified; C-32 blocked | [REL-03](rel-03-suspend-permit.md) | S0–S14; `w-27.test.tsx` | — | — (REL-03-G1: response says `delivery_unavailable`) |
| RG-04 | W57: export a dataset, then the history | file downloads; receipt in W60 | [REG-01](reg-01-official-exports.md) | E1–E13; `ExportsPage.test.tsx` | — | no RFC column until REG-01-G1 is fixed; max 10 exports per hour |
| RG-05 | W58: register, start, take, resolve an ARCO request | deadline bar and statuses | [REG-02](reg-02-arco.md) | A1–A8 (API) | the whole screen (no Vitest) | — (REG-02-G1: calendar days, #120) |
| RG-06 | W59: create and revoke a transfer authorization | listed; revoke needs 10 characters | [REG-03](reg-03-data-transfers.md) | T1–T6 (API) | the whole screen (no Vitest) | no consumer uses it until REG-03-G1 |
| RG-07 | W60: access and export tabs with filters | receipts listed | [REG-04](reg-04-access-log.md) | L1–L5 (API) | the whole screen (no Vitest) | — |
| RG-08 | W61: open | two settings shown read-only | [REG-05](reg-05-retention.md) | R1, R2 (API) | the screen (no Vitest) | — |
| RG-09 | Portal settings: choose indicators, switch off and on | portal follows the switch | [REG-06](reg-06-portal-settings.md) | R0–R5 (as admin) | the screen (no Vitest) | expect 403 for regulatory until REG-06-G2 (role matrix); do it as admin |
| RG-10 | W38: open | list | [LAB-06](lab-06-uieb-shipment.md) | — | — | expect 403 until LAB-06-G4 (role matrix) |

### 3.8 Admin (web, `demo-admin`; platform steps with `demo-platform`)

| # | Step | Expected result | Flow | Proved by | Human check | Gap |
|---|---|---|---|---|---|---|
| AD-01 | W48: new user with email, profile and center scope; temporary password | user listed; password shown once | [PEO-01](peo-01-users.md) | R1–R7; W48 Vitest | — | ACC-02-G1: the email is not saved |
| AD-02 | W1 with that user: forced password change | lands in the area home | [ACC-01](acc-01-web-sign-in.md) | R5, R6 | change-password screen (no Vitest, ACC-01-G1) | — |
| AD-03 | W1 "Forgot your password?" for that user | reset email arrives | [ACC-02](acc-02-password-reset.md) | A2–B8 | read the email | expect no email until ACC-02-G1 is fixed |
| AD-04 | W49: enter an RFC, "Show", "Hide" | masked RFC, logged reveal | [PEO-02](peo-02-person-record.md) | R1–R6 | reveal/hide UI (no Vitest, PEO-02-G4) | expect failure until PEO-02-G1 and PEO-02-G2 are fixed |
| AD-05 | W49: "Sign out on their phone" for `demo-courier-2` | session revoked with final upload; then C-31 | [ACC-05](acc-05-lost-phone.md) | R10 | button (no Vitest) | — |
| AD-06 | W65: copy a profile, toggle codes, change a membership scope; one user with an empty scope signs in | changes take effect; empty-scope user sees no data and no errors (#431 edge case) | [PEO-05](peo-05-roles-matrix.md) | R1–R6; `w-03.test.tsx` | empty-scope user on web and phone | — |
| AD-07 | W62: new version of the revisit frequency 7 → 6 days from tomorrow (R9) | history shows before/after; phone refreshes when it starts | [ADM-01](adm-01-rule-parameters.md) | P1–P8; `m-06.test.ts` | phone refresh at `next_change_at` (day 2) | — |
| AD-08 | `/settings/entomology-bands`: new band version | band listed | [ADM-01](adm-01-rule-parameters.md) | B1–B6 (API) | the screen (no Vitest, ADM-01-G1) | — |
| AD-09 | W63: add an item, deactivate it while a phone draft uses it | phone capture goes to review; new snapshot refuses it | [ADM-02](adm-02-catalogs.md) | K1–K11; `CatalogsPage.test.tsx` | open draft on the phone | — |
| AD-10 | W64: create `review-followup`; change an SLA | type in W30 and P23 | [SUP-08](sup-08-incident-types.md) | T1–T14; `w-06.test.tsx` | new type in P23 | — |
| AD-11 | W66: new key for a center, call the institution API, revoke | data, quota 429, 401 after revoke | [ADM-03](adm-03-api-keys.md) | K1–I12, R1–R4 | the screen (no Vitest, ADM-03-G1) | figures withheld until POR-01-G1 |
| AD-12 | W67: search phones, sort by version | the S24 listed with its version | [ADM-05](adm-05-phones.md) | P1–P3; `PhonesPage.test.tsx` | — | — (versions and APK: #146) |
| AD-13 | W68: settings, support contact, logo; centers list, create, close checklist | saved; P31 shows the contact | [ADM-04](adm-04-organization-centers.md) | O1–C9; `w-03.test.tsx` | center screens (no Vitest, ADM-04-G1) | — |
| AD-14 | W50: issue a 30-day certificate with evidence to `demo-courier-1` | eligibility reaches the phone | [PEO-03](peo-03-trainings.md) | T1–T6 | training gate on P18 | expiry notice not delivered until PEO-03-G2 |
| AD-15 | W51: score the courier | evaluation in history | [PEO-04](peo-04-evaluations.md) | E1–E9; `W51Page.test.tsx` | — | third adverse notice not delivered until PEO-04-G4 |
| AD-16 | W45: plan a release on `PERMIT-MER-04` for `demo-courier-1` | task on the phone (C-14) | [REL-04](rel-04-plan-release.md) | L2–M5 | release points listed | — (needs 10b204f7 on master) |
| AD-17 | W20/W21: new motorcycle, void one; letters tab | listed; voided struck through | [FLT-01](flt-01-motorcycles.md), [FLT-02](flt-02-responsibility-letters.md) | F1–F10, L1–V3 | — | no letter create form (FLT-02-G1) |
| AD-18 | `/platform` as `demo-platform`: new organization wizard, defaults, center, admin; suspend and reactivate | organization ready; missing setup listed | [ADM-06](adm-06-new-organization.md) | O1–O14 | all platform screens (no Vitest, ADM-06-G1) | ADM-06-G2: nothing lists what is missing |
| AD-19 | W1 with the shared user: organization chooser | chooser, then the chosen org's home | [ACC-01](acc-01-web-sign-in.md) | `SelectOrganizationPage.test.tsx` | the whole step (never walked live) | — (needs the second org) |

### 3.9 Government and public portal

| # | Step | Expected result | Flow | Proved by | Human check | Gap |
|---|---|---|---|---|---|---|
| PO-01 | W69 `/portal/demo` without signing in (R10) | sections, plain-language sentence, cut-off date | [POR-01](por-01-portal.md) | A1, A4; portal Vitest | visual, a11y | expect only zeros or withheld figures until POR-01-G1 |
| PO-02 | W70 trends and map; "Download CSV" | chart with table; CSV of weekly releases | [POR-01](por-01-portal.md), [POR-02](por-02-portal-downloads.md) | A2, A3; `portal-privacy.test.tsx` | chart table by keyboard | POR-01-G1 as above |
| PO-03 | W71 downloads | — | [POR-02](por-02-portal-downloads.md) | — | — | FALTANTE: skip (POR-02-G1) |
| PO-04 | After RG-09 switches the portal off: open W69 | 404 | [REG-06](reg-06-portal-settings.md) | R4, R5 | — | — |
| PO-05 | `demo-government` signs in, sidebar "Public portal" | opens the portal | [POR-02](por-02-portal-downloads.md) | code read only | the whole step | — |

## 4. Cross-role journeys (#431)

| Journey | Steps |
|---|---|
| R1 Biological lot: register, print labels, dispatch, reception with missing items, close the discrepancy | WH-02, WH-03, WH-05, WH-06, S-15, S-16 |
| R2 New version of a quadrant: resolve points left outside, 4 points in a new block | K-01 (K-02 for release points) |
| R3 Lab receives 20 bags and counts | C-09, S-06, EN-02, EN-03, EN-04, EN-07 |
| R4 UIEB shipment, Annex VI, RFC column empty | EN-14 (expected to fail), RG-06 |
| R5 First permit type, a permit, suspension, release blocked | RG-01, RG-02, RG-03, C-32, K-04 |
| R6 Critical incident overdue, escalated and closed with evidence | C-18, S-12, K-09 |
| R7 Approve relocation and observe a shift | C-12, S-10, S-11, C-25 |
| R8 From the block index to the bag in ≤ 5 clicks | EN-12, K-06 (as admin until the role matrix is fixed) |
| R9 Versioned parameter: revisit frequency 7 → 6 days | AD-07, then C-03 on day 2 |
| R10 Government portal | PO-01, PO-02, PO-04, PO-05 (download step skipped) |
| Courier day: open, route, captures, close | C-01…C-24, S-05 |
| Office review | S-06…S-12, S-17 |
| Lab count | EN-02…EN-06 |
| Dashboards | S-19, K-06…K-08, EN-12, EN-13, PO-01, PO-02 |
| Admin | AD-01…AD-19 |
| Edge: offline phone mid-day | C-23 |
| Edge: user with an empty scope | AD-06 |
| Edge: restore onto an empty database | section 6.3 |
| #143 close with supplies in hand | C-24, S-17 |
| #138 removal not recovered | C-13, S-13 |
| #9 normal check is the shortest capture | C-09 compared with C-10…C-16 |
| #446 load times | before/after load times of the 5 screens #446 lists (inventory home, incidents, W6, W29, W35) on the prod-like profile (`web/README.md` "Judging real speed") |
| #371 tracker battery | C-22 over an 8 h shift; record it in `mobile/src/features/track/README.md` |

All ten journeys and every #431 item map to steps. R4 cannot pass today.

## 5. Phone-only checklist (S24)

NOT VERIFIED items from every flow file and the batch notes. Tick each on the S24. "130 %" means system font scale 130 %.

**P1 / P2 sign-in and lock** ([ACC-03](acc-03-phone-sign-in.md), [ACC-05](acc-05-lost-phone.md))
- [ ] P1 and P2 render; SQLCipher database opens after sign-in and after a reboot
- [ ] Keystore-backed secure storage keeps the session across app restarts
- [ ] Class 3 biometric unlock; PIN lock after idle; wrong PIN limit
- [ ] Sign-in time on the S24 (PBKDF2, #211)
- [ ] "Session closed" screen and one real final upload after a remote revoke

**P3–P7 shift open** ([FLD-01](fld-01-open-shift.md), [FLT-03](flt-03-services-safety-hold.md))
- [ ] Motorcycle QR scan with the camera
- [ ] Odometer photo: open, cancel, retake, use
- [ ] Offline-map readiness check at departure
- [ ] Held or blocked motorcycle: catalog, shift banner, change refused `motorcycle_blocked`

**P8 supply receipt** ([FLD-02](fld-02-supply-receipt.md), [INV-05](inv-05-labels.md), [INV-09](inv-09-courier-assignment.md))
- [ ] Printed lot QR read by the camera
- [ ] Signature pad draws and uploads
- [ ] Upload over mobile data (Wi-Fi off)
- [ ] Cancelled release disappears from the P8 list

**P9 / P10 day plan and map** ([FLD-03](fld-03-day-plan.md), [GEO-04](geo-04-offline-tiles.md), [SUP-03](sup-03-quadrant-assignment.md), [SUP-04](sup-04-weekly-schedule.md), [SUP-05](sup-05-risk-import.md), [SUP-09](sup-09-quadrant-closure.md), [REL-04](rel-04-plan-release.md))
- [ ] `merida.pmtiles` first download; offline rendering; airplane mode
- [ ] Map framing (camera fit) and external navigation handler
- [ ] Plan after a W25 quadrant move and a W26 bulk reassignment
- [ ] Risk badge and protocol after the W27 import
- [ ] Release task after a W26 reassignment
- [ ] Remove tasks and the closed-quadrant state after W33
- [ ] TalkBack reading of the task list

**P11 / P12 / P21 scanner** ([FLD-09](fld-09-supply-detail-invalid-code.md))
- [ ] Camera scan of a W19 label, torch, vibration on a good read
- [ ] P12 and P21 at 130 % with TalkBack, light and dark

**P13–P17 ovitrap captures** ([ovitrap-check](ovitrap-check.md), [FLD-04](fld-04-place-ovitrap.md), [FLD-06](fld-06-replace-ovitrap.md), [FLD-07](fld-07-relocate-ovitrap.md), [FLD-08](fld-08-remove-ovitrap.md))
- [ ] P14 check: 15 taps + 2 scans from scan to Save; compare with the other captures (#9)
- [ ] P13 label scan, photo, GPS accuracy line
- [ ] P15 label scan, photo, GPS
- [ ] P16 camera, GPS, "suggest relocation" banner
- [ ] P17 camera, GPS, recovered / not-recovered sheet
- [ ] Draft survives a force-stop; photo uploads as JPEG
- [ ] Open draft with a catalog item deactivated meanwhile (ADM-02)
- [ ] TalkBack, 130 % and dark mode on capture and photo screens (#253)

**P18 / P19 release** ([FLD-10](fld-10-record-release.md), [REL-03](rel-03-suspend-permit.md), [PEO-03](peo-03-trainings.md))
- [ ] Sachet counter, photo
- [ ] GPS fix inside a real polygon with ≤ 15 m accuracy
- [ ] Training gate with and without a certificate
- [ ] P19 lists the suspension with no Save

**P20 sample, P22 fuel, P25 community** ([FLD-11](fld-11-sample-collect.md), [FLD-12](fld-12-fuel-load.md), [FLD-15](fld-15-community-activity.md))
- [ ] P20 camera, GPS, typed code; lab reminder clears after reception
- [ ] P22 receipt camera and retake, odometer
- [ ] P25 form, incident link, sync

**P23 / P24 incidents and emergency** ([FLD-13](fld-13-phone-incident.md), [FLD-14](fld-14-emergency.md), [SUP-08](sup-08-incident-types.md))
- [ ] P23 rendering, camera, photo upload, TalkBack
- [ ] New incident type visible after the catalog refresh
- [ ] P24 emergency and work dialer
- [ ] Emergency surface from the lock screen and from P32
- [ ] GPS preload on P24

**P26 / P27 close** ([FLD-16](fld-16-close-shift.md), [INV-10](inv-10-reconciliation.md))
- [ ] Native location tracking stops at close
- [ ] Shrinkage photo
- [ ] 130 % text and dark mode on the close screens (#143, #253)

**P28 notices and shift reply** ([ACC-09](acc-09-notifications.md), [FLD-17](fld-17-validate-shift.md), [SUP-01](sup-01-review-queue.md))
- [ ] P28 list and notice detail render; tapping opens the right screen
- [ ] Notices for in review, rejection and `permit.suspended`
- [ ] Shift reply screen: keyboard, 500-character limit, TalkBack
- [ ] The phone marks notices read

**P29 history and correction** ([FLD-18](fld-18-void-correct.md))
- [ ] P29 rendering and search
- [ ] Correction wizard on a repeat check

**P30 training** ([FLD-19](fld-19-phone-training.md))
- [ ] Open from Help; refresh online and offline (after FLD-19-G1)
- [ ] Light/dark, 130 %, TalkBack on the status cards

**P31 settings** ([FLD-25](fld-25-phone-settings.md), [ACC-04](acc-04-phone-sign-out.md))
- [ ] P31 and "Información técnica" render
- [ ] Large text and dark mode applied across all screens
- [ ] Lock → PIN unlock
- [ ] Test event from a dev build reaches P28
- [ ] Sign-out button, offline guard, back to P1 (after the branch merges)

**P32 track and speed lock** ([FLD-21](fld-21-track-speed-lock.md), [SUP-02](sup-02-live-shifts.md))
- [ ] Lock and unlock at real speed
- [ ] Emergency call from the lock
- [ ] Background tracking with the screen off; Samsung process killing
- [ ] Track upload cadence matches the W28 dot
- [ ] Battery use over an 8 h shift (`adb batterystats`, #371)

**P33 / P33b calendar** ([FLD-22](fld-22-calendar.md))
- [ ] Month grid and day list against S13/S05
- [ ] MapLibre route lines on P33b
- [ ] Midnight re-read
- [ ] TalkBack labels on the 48 dp cells, light/dark, 130 %

**Sync and background** ([FLD-23](fld-23-offline-sync.md), [ADM-07](adm-07-notification-producers.md), [ADM-01](adm-01-rule-parameters.md))
- [ ] Radio loss in the middle of a request
- [ ] Force-stop while sending
- [ ] Doze with pending events
- [ ] Real expired access token
- [ ] Calm retry on 429 `sync_in_progress` at bootstrap and at sign-in
- [ ] Rules refresh at `next_change_at`
- [ ] A phone silent for more than 1440 min raises `device.not_uploading`

**App update** ([FLD-24](fld-24-app-update.md))
- [ ] Update in dedicated mode (after #146; skip now)

## 6. Not covered by the flows map

### 6.1 Security (#431: `security-reviewer`, no open blocking finding)
Not covered by the flows map:
- [ ] A `security-reviewer` pass over auth, organization isolation and personal data on the merged master.
- [ ] Cross-organization attempts on the web with the shared user and the second organization (the map ran with one organization).
- [ ] Upload validation (type, size, content) for photos, signatures, RPBI receipts, CSV and PDF imports.
- [ ] CSP and security headers on the nginx web container (`vite preview` sends none, CLAUDE.md lesson).
- [ ] Session lifetime of 12 h on the web and idle lock on the phone against the owner's policy.

Known findings to hand to the reviewer (already in gaps.md):
- FLD-13-G1: couriers can list every incident of their center.
- FLT-02-G5: a courier's phone token reads every responsibility letter of the motorcycle.
- REG-04-G4: no `Cache-Control: no-store` on `/access-log/` and `/export-log/`.
- ACC-05-G1: a revoked-session phone signs in again with the password.

### 6.2 Accessibility (#431: no blocking failure on W1, W25, W35, W53, W54)
Not covered by the flows map (it used Vitest and API replay, not a manual a11y walk):
- [ ] Keyboard-only walk of W1, W25, W35, W53 and W54: order, visible 2 px focus, no traps, modals return focus.
- [ ] Contrast at least 4.5:1 in light and dark; no text under 12 px.
- [ ] Targets at least 24 × 24 px.
- [ ] Status never by color alone; charts on W53 and W54 have an equivalent table.
- [ ] Layouts survive +30 % text (English) and 200 % zoom.
- [ ] Screen reader reads live regions for toasts and scan results on W35.
- [ ] Screenshots at 1440 and 1024 px, light and dark, against the kit checklist (homologation gate).

Web screens with no Vitest, to look at in the same pass: forced password change, W2, `/settings/entomology-bands`, W66, W68 centers, `/platform/*`, W52, W46 list and map, W40 and the PCR screens, W38, W49 RFC and phone sign-out, W58, W59, W60, W61, portal settings, W47 list and status dialog, W32, W23/W24 editor.

### 6.3 Backup and restore (#431: a backup is restored and the app works)
Not covered by the flows map at all:
- [ ] `pg_dump` of the compose Postgres at the end of day 1 (its own port, never 5432).
- [ ] Restore onto an **empty** database on a fresh compose project; run migrations; no errors.
- [ ] Uploaded files (photos, signatures, RPBI, PDF reports): confirm where the stack keeps them and back them up with the database.
- [ ] The web works on the restored data: sign in, W30, W29, W35, W53, a photo opens.
- [ ] The phone works against the restored server: bootstrap, one capture, sync (observe how the cursor behaves; the expected result is not documented).
- [ ] Record the time the restore took.

## 7. Open owner questions that change expected results

1. Role matrix: who plans releases and registers permits; what the coordinator, warehouse and regulatory see and do; who owns material requests and UIEB shipments. Changes K-03…K-08, WH-10, WH-11, EN-12, EN-14, EN-16, RG-02, RG-09, RG-10. ([PEO-05](peo-05-roles-matrix.md))
2. Blind QA: hide a second entomologist's counts from W35/W53 totals, or only during QA? Changes EN-04, EN-12. ([LAB-02](lab-02-egg-count.md))
3. Portal: minimum k, totals period, who publishes, what W71 offers. Changes PO-01, PO-02, AD-11. ([POR-01](por-01-portal.md), [POR-02](por-02-portal-downloads.md))
4. Unknown label at reception: reject, quarantine or add to the transfer? Changes S-15, S-16. ([INV-07](inv-07-reception.md))
5. Quadrant closure: refuse a new version after closing, or reopen explicitly? Changes S-13. ([SUP-09](sup-09-quadrant-closure.md))
6. Courier's own records: which own records may the courier void (C-26), and scores or pass/fail only on P30 (C-27)? ([FLD-18](fld-18-void-correct.md), [FLD-19](fld-19-phone-training.md))
7. Accident before the shift opens: which center owns it? Changes C-19. ([FLD-14](fld-14-emergency.md))
8. Pending tasks on a quadrant move: should they follow the quadrant? Changes S-03. ([SUP-03](sup-03-quadrant-assignment.md))
9. Permit suspension: notify all couriers or only the permit's; cancel pending release tasks? Changes RG-03, C-32. ([REL-03](rel-03-suspend-permit.md))
10. Unrecovered removal outside a closure: open an incident or notify? Changes C-13. ([FLD-08](fld-08-remove-ovitrap.md))
11. Offline map: must departure require a downloaded map? Changes C-04, C-07. ([GEO-04](geo-04-offline-tiles.md))
12. Web void of an accepted reading on W4, or correction only from the phone? Changes S-14. ([ovitrap-check](ovitrap-check.md))
13. ARCO: business days and which calendar? Changes RG-05. ([REG-02](reg-02-arco.md))
