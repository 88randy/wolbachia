# Flow FLT-03: services and the severe-check safety hold

- **Roles:**
  - courier: reports a severe check on shift open or motorcycle change, from the phone;
  - supervisor: W30 review, accept or void, and W21 clear-fault (`review.resolve`, `motorcycle.clear_fault`);
  - admin: registers services and inspections (`motorcycle.manage`);
  - the coordinator has no access.
- **Goal:** a severe check (brakes, tires, lights...) stops the motorcycle until someone with authority decides. Accepting it creates a block that needs an inspection and fault evidence to clear. Discarding it needs a safety disposition: an inspection record plus evidence. Services set the next maintenance date and km.
- **Priority:** P2.
- **Motorcycle used:** **WBF-B5-M1** (created by this agent in FLT-01, used by no other agent).
- **Status:** PARCIAL.
  - The server side is COMPLETO-RECORRIDO end to end:
    - hold, guard on other couriers, dependent events held;
    - void with safety disposition, accept, block, clear-fault with evidence;
    - inspection service and metrics.
  - Backend tests 56/56 + 12 and phone tests 43/43 pass.
  - Broken in the web: W30 cannot discard a severe hold, because it sends only a reason and revision (G1). A pending severe hold is invisible in W21 and in the phone catalog (G2).

## Diagram

```mermaid
sequenceDiagram
  actor C as Courier (phone)
  participant API as API
  actor S as Supervisor (W30 / W21)
  actor A as Admin (W21 services)
  C->>API: sync shift.motorcycle_change {checks: brakes severe}
  API-->>C: in_review severe_check (motorcycle held)
  C->>API: sync fuel.load (same motorcycle) → in_review causal_parent_pending
  Note over API: other couriers: motorcycle_blocked {pending_severe_review}
  alt discard (false alarm)
    A->>API: POST /motorcycles/{id}/services/ {kind: inspection}
    S->>API: POST /uploads/ (context review_item)
    S->>API: POST /reviews/{id}/void/ {reason, safety_disposition{inspection_id, attest_safe_now}, evidence_ids}
    API-->>S: 201 voided; dependent fuel item voidable
  else accept (real fault)
    S->>API: POST /reviews/{id}/accept/
    API-->>S: 201; MotorcycleBlockEvent (is_blocked, severe_check)
    S->>API: POST /uploads/ (context motorcycle_fault)
    S->>API: POST /motorcycles/{id}/clear-fault/ {reason, evidence_ids, expected_revision}
    API-->>S: 200 unblocked
  end
```

## Steps

| # | Screen | Action | Endpoint | Effect | Next | Status · evidence |
|---|---|---|---|---|---|---|
| 1 | P (phone) shift open / motorcycle change | mark a check severe | sync `shift.motorcycle_change` | review item `severe_check`, motorcycle held | W30 | COMPLETO-RECORRIDO (H1) + mobile `motorcycle-change.test.ts` 24/24, `m-04.test.ts` 19/19 |
| 2 | phone (other courier) | take the held motorcycle | sync | rejected `motorcycle_blocked {pending_severe_review}` | — | COMPLETO-RECORRIDO (J1) |
| 3 | W30 `/operations/reviews` | discard the severe item | `POST /reviews/{id}/void/` (`use-review-command.ts:127`) | — | — | ROTO: the web sends only `reason` + `expected_revision` → 409 `safety_disposition_required` (L1, G1) |
| 4 | W21 Services tab | register inspection | `POST /motorcycles/{id}/services/` | service + next due | W30 | COMPLETO-RECORRIDO (L3, L7) + Vitest "inspection registration uses the real service body…" |
| 5 | W30 | accept the severe item | `POST /reviews/{id}/accept/` | block event, fault | W21 | COMPLETO-RECORRIDO (N2, N3); reviews Vitest 25/25 |
| 6 | W21 incidents tab | clear fault with evidence | `POST /uploads/` + `POST /motorcycles/{id}/clear-fault/` | unblocked, fault `is_cleared` | — | COMPLETO-RECORRIDO (N7–N12) + Vitest "verified fault evidence uses one exact parent…" |

## Replay evidence (isolated stack `wbflows`, 2026-12-07)

Scripts `scratchpad/replay/b5/flt03b.py` … `flt03g.py`.

- **Setup:** couriers 4, 5 and 6 already had open shifts (JOR-0276 on M-DEMO-05, JOR-0275 on M-DEMO-04, JOR-0274 on M-DEMO-02), so the hold was entered with `shift.motorcycle_change`, not `shift.open`.
- **H1:** courier-4 changes from M-DEMO-05 to WBF-B5-M1 with brakes severe → `in_review severe_check`.
- **H2, I1, I2:**
  - The phone catalog still shows WBF-B5-M1 `is_blocked: false`.
  - W21 shows it as not blocked, with no fault.
  - The pending hold is visible only in W30 (G2).
- **H3:** courier-4 `fuel.load` on WBF-B5-M1 during the hold → `in_review causal_parent_pending`.
- **J1:** courier-5 changes to WBF-B5-M1 with all checks ok → rejected `motorcycle_blocked {reason: pending_severe_review}`. The server guard works.
- **L1:** W30-style void (reason + revision only) → 409 `safety_disposition_required`.
- **L2:** legacy unblock → 409 `motorcycle_not_blocked`.
- **L3:**
  - Supervisor service create → 403; a bad `kind` → 400.
  - Admin inspection service (interval 3000 km / 90 days) → 201.
- **L4:** void with `safety_disposition` but no evidence → 409 `safety_evidence_required`.
- **L5:** upload with context `review_item`, then void with `safety_disposition {inspection_id, attest_safe_now: true}` + `evidence_ids` → 201 voided.
- **L6:** the dependent fuel item is voided → 201.
- **L7:** metrics show the next service due at 3100 km / 2027-03-07.
- **L9:** voiding the inspection used by the disposition → 409 `service_has_safety_disposition`.
- **N1, N2:** a second change with tires severe → `in_review`; the supervisor accepts → 201.
- **N3, N4:** WBF-B5-M1 is `is_blocked` with reason `severe_check` (revision 1). The W21 incidents tab shows 1 fault.
- **N5, N6:**
  - courier-4's open shift is now on WBF-B5-M1, and the phone catalog shows it blocked;
  - shift validation blockers include `motorcycle_safety_hold`.
- **N7–N9:**
  - legacy unblock → 409 `motorcycle_inspection_required`;
  - clear-fault without evidence → 400 (empty list);
  - stale revision → 409.
- **N10–N12:** clear-fault with `motorcycle_fault` evidence → 200, unblocked, revision 2. The fault shows `is_cleared` and the clearing reviewer.
- **N13:** coordinator → 403.

## Lists, states and validations
- **Review item:**
  - `in_review severe_check` → `accepted` (block) or `voided`;
  - a void needs `safety_disposition` + evidence bound to the review item;
  - dependents of the held event wait (`causal_parent_pending`).
- **Motorcycle:** `held` (pending severe, server-side only) → `blocked` (accepted) → `cleared` (clear-fault with evidence + revision).
- **Services:** kind (inspection / maintenance...), interval km and days; a service used by a safety disposition cannot be voided.

## Mid-flow failures

| Failure | Behaviour | Evidence |
|---|---|---|
| Another courier takes the held motorcycle offline | rejected on sync, `motorcycle_blocked` | J1 |
| Fuel load during the hold | held as dependent, voidable with the parent | H3, L6 |
| Inspection voided after the disposition | refused, 409 | L9; `test_safety_disposition_arbitrates_inspection_void_and_releases_rollback` |
| Two supervisors clear at once | 409 revision | N9; `test_clearance_requires_grant_evidence_and_revision` |

## Tests that prove it

| Layer | File | Command | Result 2026-12-07 |
|---|---|---|---|
| Backend | `test_reviews_b_17.py` + `test_motorcycle_change_review_389.py` | pytest in `wbflows-api-1`, DB `wbf_b`, `--reuse-db` | 56/56 pass (2 min 07 s) |
| Backend | `test_fleet_b_05.py` (12, incl. `test_clearance_requires_grant_evidence_and_revision`) | same | 12/12 pass |
| Web | `src/fleet` actions (11), `src/operations/reviews` (25) | `cd web && npx vitest run src/fleet src/operations/reviews` | pass; no test for a severe-void in W30 (G1) |
| Mobile | `m-04.test.ts` (19), `motorcycle-change.test.ts` (24) | `cd mobile && npm test -- <file>` | 43/43 pass |

## Gaps found in this flow
- **FLT-03-G1:** W30 cannot discard a severe hold. `web/src/operations/reviews/use-review-command.ts:127` sends only `reason` and `expected_revision`. It has no inspection picker, no `attest_safe_now` and no evidence upload, so the API answers 409 `safety_disposition_required` (L1). A false alarm can only end by accepting it and then clearing the fault. Blocks integral test: yes. Production: yes. Destination: #431.
- **FLT-03-G2:** a pending severe hold is invisible outside W30. W21 and the phone catalog show `is_blocked: false` while the server already refuses the motorcycle to other couriers (H2, I1, J1). The courier only learns about it on sync rejection. Blocks: no. Production: yes (confusing). Destination: backlog.
- **FLT-03-G3:** clear-fault needs fault evidence but no inspection or service record (N10). The legacy unblock asked for an inspection (N7). Blocks: no. Destination: owner question.
- **FLT-03-G4:** the blocked motorcycle on the phone (catalog, shift banner, change refusal) was proven by API and Jest only, not on a device. Blocks integral test: yes for the device pass. Destination: #431 (S24 pass).

## Questions for the owner
- To discard a severe check as a false alarm, must there always be an inspection record and a photo, or is the supervisor's word with a reason enough?
- To clear an accepted fault, should we also require an inspection or service record?
- Should a pending severe check already show the motorcycle as "on hold" in W21 and on the phone?

## Data left on `wbflows`
- WBF-B5-M1:
  - cleared (revision 2): one accepted severe fault, cleared with evidence;
  - inspection service `d745fe80…` (protected by the disposition).
- Reviews:
  - voided: courier-4's first change (brakes) and the dependent fuel load;
  - accepted: courier-4's second change (tires);
  - rejected change from courier-5.
- courier-4's shift JOR-0276 now runs on WBF-B5-M1, and M-DEMO-05 is free.
