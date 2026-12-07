# SUP-01: review queue W30, accept, void, open incident

- **Roles:** supervisor (W30 `/operations/reviews`, `review_item.read` + `review_item.decide`); coordinator reads the queue only (`review_item.read`); courier produces the items from the phone.
- **Goal:** every captured event the server holds back (`in_review`) or refuses (`rejected`) appears in W30 with its evidence and the server evaluation. The supervisor accepts it (the effect is applied once), voids it with a reason, or opens a follow-up incident. Each decision is an immutable, revisioned record.
- **Priority:** P1.
- **Status:** PARCIAL. List, detail, accept and void are COMPLETO-RECORRIDO (Q1–Q11) and W30 Vitest is green. "Open incident" is ROTO on the demo seed: it needs an incident type `review-followup` that the seed does not create (SUP-01-G1). With that type configured it is COMPLETO-AUTO (`test_reviews_b_17.py`).

Related: the reference replay of a single check in review is in [ovitrap-check.md](ovitrap-check.md); W30 as a step of shift validation is in [fld-17-validate-shift.md](fld-17-validate-shift.md); release transit reviews are in [fld-10-record-release.md](fld-10-record-release.md).

## Diagram

```mermaid
sequenceDiagram
  actor C as Courier (phone)
  participant API as API
  actor S as Supervisor (W30)
  C->>API: POST /field/sync/ (batch) -> in_review (gate) or rejected (rule)
  API->>API: ReviewItem {kind, code, evaluation}; notices field.event_in_review / field.event_rejected
  S->>API: GET /review-items/?decision_state=pending&page_size=25 (default chip "Pending")
  S->>API: GET /review-items/{id}/ (original envelope, evaluation.can_accept, blockers, timeline)
  alt accept (only if evaluation.can_accept)
    S->>API: POST /review-items/{id}/accept/ {reason, expected_revision}
    API->>API: re-runs the handler -> operational rows (reading, bag, release...)
  else void
    S->>API: POST /review-items/{id}/void/ {reason, expected_revision}
  else open incident
    S->>API: POST /review-items/{id}/open-incident/ {reason, expected_revision}
    API->>API: Incident type review-followup, linked to the item (item stays pending)
  end
```

## Steps

| # | Screen | Action | Endpoint | Effect | Next | Status · evidence |
|---|---|---|---|---|---|---|
| 1 | phone (background) | courier sends a batch whose `sent_at` is 10 min late | `POST /field/sync/` | check 3 → `in_review clock_skew`; checks 1–2 → `rejected ovitrap_reading_exists` (already checked this week) | W30 | COMPLETO-RECORRIDO (Q1) |
| 2 | W30 list | open the queue; default chip "Pending" | `GET /review-items/?decision_state=pending&page_size=25` (`review-query.ts:17-27`) | 69 pending; rows `code, kind, event_type, courier, device, decision_state, params` | detail | COMPLETO-RECORRIDO (Q2) + Vitest `reviews.test.tsx` "the queue shows each decision and lists pending items by default" |
| 3 | W30 filters | kind, search, "all" | `?kind=in_review&search=ovitrap.check`, no `decision_state` for "all" | 3 rows; "all" = 87 | — | COMPLETO-RECORRIDO (Q2b, Q2d) |
| 4 | W30 detail (`?item=<uuid>`) | read evidence and evaluation | `GET /review-items/{id}/` | `original_event`, `evaluation {can_accept, blockers, subjects, scope_resolved}`, `decision_state {revision, terminal}`, `timeline` | decide | COMPLETO-RECORRIDO (Q3) |
| 5 | W30 Accept | accept with reason | `POST /review-items/{id}/accept/` (`review-command.ts:22-35`, body from `use-review-command.ts`) | 201 decision rev 1 `accepted`; the reading for OVT-0024 is created (22:08:03) | W4 | COMPLETO-RECORRIDO (Q8) |
| 6 | W30 Accept on a rejected source | button disabled (`can_accept: false`) | (server refuses if forced) | 409 `review_blocked` `source_rejected` | void | COMPLETO-RECORRIDO (Q5) + Vitest "a rejected release … never offers acceptance past its safety blocker" |
| 7 | W30 Void | void with reason (shared reason dialog) | `POST /review-items/{id}/void/` | 201 rev 1 `voided`, terminal | — | COMPLETO-RECORRIDO (Q5b, Q6) |
| 8 | W30 Open incident | open a follow-up incident | `POST /review-items/{id}/open-incident/` | demo seed: 409 `review_blocked` `incident_configuration_unavailable`; W30 says "Incident settings unavailable" (`reviews.reason.incidentConfigurationUnavailable`) | W6 | ROTO on seed (Q7, SUP-01-G1); COMPLETO-AUTO when configured (`test_reviews_b_17.py::test_followup_leaves_original_incident_slot_free_and_never_grants_parent_evidence`) |
| 9 | phone | courier learns the outcome | notices `field.event_in_review` / `field.event_rejected` (bootstrap, sync `notifications`) | in the phone inbox | — | COMPLETO-RECORRIDO for the notices (supervisor panel shows them, see SUP-07 E3 output); inbox rendering NOT VERIFIED (#431) |

## Replay evidence (isolated stack `wbflows`, 2026-12-07)

Script `sup01.py` (scratchpad `replay/b2`, outside git). Courier `demo-courier-4` (shift JOR-0276, M-DEMO-05), supervisor `demo-supervisor-2`.

- **Q1:** one batch, three `ovitrap.check`, `sent_at` and `device_time` 10 min in the past → results `rejected ovitrap_reading_exists`, `rejected ovitrap_reading_exists`, `in_review clock_skew`. The courier's bootstrap offered ovitraps of Q-MER-02/Q-MER-03 although it is assigned Q-MER-05 (courier scope is organization-wide in the seed; see SUP-03-G3).
- **Q2:** pending list 200, count 69, our three items on page 1. `?kind=in_review&search=ovitrap.check&decision_state=pending` → 3. `decision_state=all` → 400 (the UI sends no filter for "all"). An unknown `ordering` is ignored (200). `search` also matches the courier's email (`reviews/views.py:46`).
- **Q3:** detail of a rejected item: `can_accept: false`, `blockers: ["source_rejected"]`, revision 0.
- **Q4:** `demo-coordinator` accept → 403. Reason `short` → 400 `void_reason_too_short {min_length: 10}`.
- **Q5:** accept a rejected item → 409 `review_blocked source_rejected`, `unblocked_by_role: "admin"` (misleading, same as FLD-17-G1). Void → 201 terminal; a second void with the stale revision → 409 `review_conflict`.
- **Q6:** void the other rejected item → 201.
- **Q7:** open-incident on the `clock_skew` item → 409 `review_blocked incident_configuration_unavailable`; the item stays `pending`, `can_accept: true`, no timeline entry.
- **Q8:** accept the same item → 201 `accepted`; `OvitrapReading` for OVT-0024 created at 22:08:03 (ORM read).
- **Q10:** pending count 69 → 66; none of ours left.
- **Q11:** `demo-courier-6` `GET /review-items/` → 403.
- **Data left changed:** shift JOR-0276 (courier-4, M-DEMO-05) is still open; an accepted check on OVT-0024 (Q-MER-02) by courier-4; two voided review items.

## Lists, states and validations
- **W30 list:** server paging 25; ordering `created_at | event_type | kind | code` (`reviews/views.py:45-48`); filters `kind`, `code`, `decision_state`, `search` in the URL; "Pending" is a visible default chip. There is no human code: the URL keeps the item UUID (`?item=`).
- **Decision rules:** reason 10–1000 characters (void limits); `expected_revision` mandatory; stale → 409 `review_conflict`; accept only when the fresh server evaluation allows it (`review-command.ts:5-9`); terminal items disable every action. Accept re-runs the original handler, so the operational row appears only after accept (G-PILOT-2).
- **States:** loading, error and "unavailable" (unknown or foreign item) are covered by `reviews.test.tsx`; offline disables the decision (`review-block-reason.ts`).

## Mid-flow failures

| Failure | Behaviour | Evidence |
|---|---|---|
| Two supervisors decide at once | one effect, the other 409 `review_conflict`; reason kept, explicit refresh | `test_reviews_b_17.py::test_simultaneous_decisions_have_one_effect_then_a_stale_revision_conflict`; Vitest "409 retains reason…" |
| Session expired / reauthentication | the write is never replayed; an explicit read is required | `web/src/operations/reviews/README.md`; Vitest "after a conflict the buttons say to refresh the evidence" |
| Permission or center scope lost mid-review | private reason purged, deep link unavailable | Vitest "scope loss removes old results…", `use-review-guard.test.tsx` |
| No network | decision disabled (`reviews.block.offline`) | `review-block-reason.ts:18` |
| Effect fails (rollback) | no partial rows, item stays pending | `test_reviews_b_17.py::test_review_rolls_back_operational_rows_and_callbacks` |

## Tests that prove it

| Layer | File | Command | Result 2026-12-07 |
|---|---|---|---|
| Web | `src/operations/reviews/reviews.test.tsx`, `review-command.test.ts`, `use-review-guard.test.tsx`, `void-reason-text.test.ts` | `cd web && npx vitest run src/operations/reviews src/scheduling src/incidents src/releases` | 28 files, 144/144 pass (shared run) |
| Backend | `test_review_items_api.py` (15), `test_reviews_b_17.py` (13), `test_review_policy_b_17.py` (6) | pytest in `wbflows-api-1`, DB `wbf_b` (shared run of 12 files) | 229/229 pass (8 min 08 s) |

## Gaps found in this flow
- **SUP-01-G1:** "Open incident" fails on the demo seed with `incident_configuration_unavailable`. It needs an active incident type `review-followup` (`backend/reviews/incident_actions.py:119-122`), which the seed never creates (`backend/organizations/demo_seed/operations.py:27-32`) and which is not in the incident-type catalog either (`GET /incident-types/unconfigured-items/` → 0). The W30 message says only "Incident settings unavailable"; it does not tell the supervisor which type an admin must configure. Blocks integral test: yes (the button is in the W30 script). Production: yes until an admin configures it. Destination: #431 checklist (seed + setup step), plus owner question.
- **SUP-01-G2:** `source_rejected` has no plain-language label (`packages/i18n/src/locales/*/reviews.ts` has no `reviews.reason.sourceRejected`), so a rejected item explains itself as "Needs review". Blocks: no / no. Destination: #376 (i18n baseline).
- **SUP-01-G3:** voiding a `rejected` item is the only way to clear it, and the decision is named "void" although nothing operational exists to void. Wording only. Blocks: no / no. Destination: backlog.
- **Phone (NO VERIFICADO, #431):** how the courier sees the in-review / rejected notice and the later decision in the P28 inbox.

## Questions for the owner
1. Should the seed (and every new organization) ship an incident type `review-followup`, or must an admin create it in W63/W64 before W30 can open incidents?
