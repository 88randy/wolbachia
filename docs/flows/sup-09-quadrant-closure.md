# SUP-09: quadrant closure wizard (W33) and removal tasks

- **Roles:** supervisor (W33 `/operations/closure`; `quadrant.close`, `schedule.manage` to plan removals, `removal.resolve` to resolve a not-recovered trap). Couriers execute `remove` tasks ([FLD-08](fld-08-remove-ovitrap.md)). W30 reviews: [SUP-01](sup-01-review-queue.md); incidents: [SUP-07](sup-07-incidents.md). `docs/web-screens.md:69` also lists the coordinator, who has none of these grants (SUP-09-G2).
- **Goal:** see what blocks closing a quadrant, plan removal tasks for its active ovitraps, resolve not-recovered removals, clear holds, and close the exact quadrant version; after closing, nothing new should happen there.
- **Priority:** P2.
- **Status:** PARCIAL. The wizard path is COMPLETO-RECORRIDO (readiness → plan → remove → resolve → incident hold → close) with W33 Vitest green, and the three 12-01 audit items are fixed (#443). But a new quadrant version or point published after closing silently reopens the quadrant and captures are accepted again (SUP-09-G1).

## Diagram

```mermaid
sequenceDiagram
  actor S as Supervisor (W33)
  participant API as API
  actor C as Courier phone
  S->>API: GET /quadrants/{id}/closure/
  API-->>S: blockers (removal_unconfirmed, removal_unrecovered, review/relocation pending, incident_quadrant_closure) with typed targets
  S->>API: POST /quadrants/{id}/closure/plan-removals/ {courier_id, due_date, expected_revision}
  C->>API: POST /field/sync/ ovitrap.remove {is_recovered}
  S->>API: POST /ovitrap-removals/{id}/resolve/ {expected_state, outcome, reason}
  S->>API: W30 / W31 / incident close for the other blockers
  S->>API: POST /quadrants/{id}/close/ {expected_revision}
  Note over API: closure belongs to QuadrantVersion rev N (epoch)
```

## Steps

| # | Screen | Action | Endpoint | Effect | Next | Status · evidence |
|---|---|---|---|---|---|---|
| 1 | W33 | readiness | `GET /quadrants/{id}/closure/` (`closure-query.ts`) | empty quadrant `can_close true`; with a trap `removal_unconfirmed` + target point | plan | COMPLETO-RECORRIDO (C1, C3) + Vitest `w-33.test.tsx` |
| 2 | W33 | plan removals | `POST /quadrants/{id}/closure/plan-removals/` (`use-closure-commands.ts`) | 201, one `remove` task per active trap; replay same; blocker shows `task_due_date` | phone | COMPLETO-RECORRIDO (C4–C6) + Vitest `w-33-removals.test.tsx` |
| 3 | phone P10 | remove task | bootstrap / `GET /schedule/` | task `WBF-01-B1-P1:remove:2026-12-07` | FLD-08 | COMPLETO-RECORRIDO (C5); rendering NO VERIFICADO |
| 4 | phone | remove, not recovered | `POST /field/sync/` `ovitrap.remove {is_recovered:false}` | task completed; blocker `removal_unrecovered`, target removal | resolve | COMPLETO-RECORRIDO (C8) |
| 5 | W33 | resolve | `POST /ovitrap-removals/{id}/resolve/ {expected_state, outcome:written_off, reason}` | 201; again → 409 `removal_state_conflict` | close | COMPLETO-RECORRIDO (C10, E10) + Vitest `w-33-removals.test.tsx` |
| 6 | W33 → W30 / incident | follow blocker link | `?peek` / `/incidents/I-…` | review and incident blockers clear after decision / close | close | COMPLETO-RECORRIDO (E2–E11) |
| 7 | W33 | close | `POST /quadrants/{id}/close/ {expected_revision}` (`send-close-attempt.ts`) | 201 closure on rev 4; again 409; readiness `is_closed true` | — | COMPLETO-RECORRIDO (F3–F5) |
| 8 | W23 / phone | after close | `POST /quadrants/{id}/versions/`, `POST /sampling-points/`, `ovitrap.place` | all accepted; quadrant reopened | — | ROTO (F7–F10, SUP-09-G1) |

## Replay evidence (isolated stack `wbflows`, 2026-12-07)

Scripts `sup09.py`, `sup09b.py`, `sup09c.py`, `sup09d.py`, `feed.py` (scratchpad `replay/b4`). Supervisor-2, coordinator, admin, courier-4 (shift JOR-0276). Quadrant WBF-01 created in [GEO-02](geo-02-quadrant-version.md) (center C-DEMO-01; no couriers 2/3 assigned).

- **C1–C2:** empty WBF-01 `can_close true`. Coordinator readiness / plan-removals / resolve → 403.
- **C3:** P1 placed (OVT-0121) → `removal_unconfirmed` with target point. P3 placement went to review (`ovitrap_speed_anomaly`) and was invisible to plan-removals until accepted in W30.
- **C4–C6:** stale plan → 409 `quadrant_revision_conflict`; plan 201 (1 task); replay same; another courier → 409 `removal_task_owner_conflict`. P4 placed (OVT-0122), plan again adds the P4 task.
- **C8–C10:** P4 removed not recovered → `removal_unrecovered`; close → 409 `geography_decision_conflict` listing blockers; resolve with a 5-char reason → 400 `void_reason_too_short` (min 10); `written_off` → 201.
- **D-phase:** a P1 removal sent with a catalog version without snapshot → `in_review` `ovitrap_catalog_version_unavailable`; W30 accept → 409 `review_blocked`; voided; re-sent after `GET /field/catalog/` → accepted (SUP-08-G2).
- **E2–E11:** phone `incident.report` scoped to WBF-01 created no blocker (SUP-08-G1). W30 open-incident (type `review-followup`) → I-000019 → blocker `incident_quadrant_closure` with link `/incidents/I-000019`; close without evidence → 409 `incident_evidence_not_ready`; with evidence → 200. W30 accepted P3 placement and P3 removal (OVT-0123 not recovered → resolved `written_off`).
- **F3–F6:** stale close → 409; close → 201 (closure `86abddec`, author supervisor-2) on revision 4; close again → 409; plan-removals → 409 `quadrant_closed`.
- **F7–F10:** coordinator publishes version 5 → 201; new point P6 → 201; courier feed seq 527 `is_closed true` rev 4, seq 528 rev 5 `is_closed false`; an `ovitrap.place` on P4 → accepted; completed remove tasks still in bootstrap.
- **Audit 12-01 re-check:** (a) a not-recovered removal is now resolvable from W33 (step 5); (b) blockers link to W30 (`review_item`), point, removal and incident targets (`test_every_visible_blocker_has_a_typed_target`); (c) plan-removals creates `remove` tasks. All three fixed.
- **Data left:** WBF-01 at rev 5 (open again), closure `86abddec` on rev 4; one active ovitrap on P4 and one pending placement review (event `2cff4ed6`); OVT-0121/0122/0123 removed; remove tasks completed; I-000019 closed; phone incident `wbf-closure-hold` open; resolved removals.

## Lists, states and validations
- **Readiness:** blockers ordered with typed `target` and `link`; `can_close` and the revision come from the server.
- **Validation:** `expected_revision` on plan/close; resolve needs `expected_state` and a reason ≥ 10; one courier owns the removal tasks of a quadrant per plan.
- **No delete:** closure is voided, not deleted (`backend/geography/decisions/closure.py`).

## Mid-flow failures

| Failure | Behaviour | Evidence |
|---|---|---|
| Removal captured but unconfirmed, no task | close waits | `test_quadrant_close_removal_443.py::test_close_waits_for_unconfirmed_removal_even_without_a_task` |
| Late capture after close (first delivery) | classified against the closed epoch, no reopen | `test_geography_decision_policy_b_33.py::test_first_delivery_classifies_closed_epoch_without_reopening` |
| Close vs removal void race | shared arbiter, winning epoch kept | `test_geography_decisions_b_33.py::test_closure_and_removal_void_share_arbiter_and_preserve_the_winning_epoch` |
| Placement in review | not counted until W30 decides | C3; SUP-09-G3 |

## Tests that prove it

| Layer | File | Command | Result 2026-12-07 |
|---|---|---|---|
| Web | `src/operations/closure/w-33.test.tsx` (4), `w-33-removals.test.tsx` (6) | shared vitest run (see SUP-02) | pass |
| Backend | `test_quadrant_close_removal_443.py` (`test_plan_creates_one_task_per_active_ovitrap_and_replays_without_writes`, `test_every_visible_blocker_has_a_typed_target`), `test_geography_decisions_b_33.py`, `test_geography_decision_policy_b_33.py` | pytest `wbflows-api-1`, `wbf_b` | pass |

## Gaps found in this flow
- **SUP-09-G1:** after closing, `POST /quadrants/{id}/versions/` and `POST /sampling-points/` still succeed (`backend/geography/views.py:157-266` has no closed check on these actions); the new revision has no closure, so the quadrant is open again, the phone feed says `is_closed false`, and captures are accepted. The closed-epoch policy (`backend/geography/decisions/capture.py`) only protects the old revision. Blocks integral test: no. Production: yes (a closed quadrant can be reopened silently). Destination: owner question, then new issue.
- **SUP-09-G2:** `docs/web-screens.md:69` gives W33 to SUP and COO; the coordinator lacks `quadrant.close`, `removal.resolve`, `schedule.manage` (`backend/organizations/defaults.py:256-275`). Blocks: no / depends on owner. Destination: owner question, then #431 (roles matrix).
- **SUP-09-G3:** a placement in review is not an active ovitrap, so plan-removals misses it until W30 decides; readiness shows the review blocker but no removal task. Blocks: no / low. Destination: backlog.
- **Phone (NO VERIFICADO, #431):** remove tasks on P10 and the closed-quadrant state on the phone.

## Questions for the owner
1. Should a closed quadrant refuse new versions and points, or should publishing a version be the explicit "reopen" (with reason)?
2. Should the coordinator run W33 (today only the supervisor and admin)?
