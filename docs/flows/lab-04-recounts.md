# LAB-04: recounts and adjudication (W36)

- **Roles:** entomologist (first counter; second counter with `recount.create`); admin (third counter and adjudicator: `recount.adjudicate` is admin-only by default). Supervisor has no access (403).
- **Goal:** a count that needs quality control (implausible value, eggs where the field said none, a daily random draw, a carried obligation) gets an independent second count by another person who cannot see the first. If the two differ by more than the tolerance (max of 10 eggs or 10 %), a third person counts and someone chooses the final value with a reason. Every attempt is kept.
- **Priority:** P2.
- **Status:** FALTANTE. The backend chain is COMPLETO-RECORRIDO by API (R0–R11): request, claim, blind second count, above-tolerance third, adjudication and history. The web W36 only lists requests and claims a role (`web/src/lab/LabRowActions.tsx:13-36`); nobody can enter the recount value or adjudicate from the web (LAB-04-G1). It also needs a QA policy and a verified method that have no screen (LAB-11). No W36 Vitest exists.

## Diagram

```mermaid
sequenceDiagram
  actor E1 as Entomologist 1 (W35)
  participant API as /api/v1
  actor E2 as Entomologist 2 (W36)
  actor A as Admin (third + adjudicator)
  E1->>API: POST /bags/{id}/counts/ {value 1500, confirmed_implausible}
  API-->>E1: 201; RecountRequest cause implausible
  E2->>API: GET /recounts/?code&state&center (W36)
  E2->>API: POST /recounts/{id}/claim/ {role second, expected_revision}
  E2-->>API: POST /bags/{id}/recount/ {request_id, value, method_version, revisions} (no web)
  API-->>E2: 201 qa_state awaiting_third (|1500-1300| > max(10, 150))
  A->>API: POST /recounts/{id}/claim/ {role third}
  A-->>API: POST /bags/{id}/recount/ (no web)
  A-->>API: POST /recounts/{id}/adjudicate/ {final_attempt_id, reason_code, reason} (no web)
  API-->>A: 201 resolved
  Note over API: beat close_due_lab_days (hourly) draws 5 per 100 counts of each closed local day
```

## Steps

| # | Screen | Action | Endpoint | Effect | Next | Status · evidence |
|---|---|---|---|---|---|---|
| 0 | (config) | QA policy with a verified `independent_qa` method | `POST /lab-qa-policy/versions/` | required before any claim | 1 | COMPLETO-RECORRIDO by API in LAB-11; FALTANTE in web |
| 1 | W35 | implausible confirmed count | `POST /bags/{id}/counts/` | request with cause `implausible` | 2 | COMPLETO-RECORRIDO (R1, R2) |
| 1b | (system) | daily draw of closed days | beat `close_due_lab_days` → `close_lab_day` (`backend/lab/recounts.py:224`) | sample requests | 2 | COMPLETO-AUTO (`test_lab_recounts_114.py`); NO VERIFICADO live (G4) |
| 2 | W36 list | filter by code, state, center | `GET /recounts/` (`lab-lists.ts:78-88`) | state `awaiting_second`, revisions; no numbers | 3 | COMPLETO-RECORRIDO (R2) |
| 3 | W36 row "Take recount" | claim second | `POST /recounts/{id}/claim/` (`ClaimRecountDialog.tsx:14-30`) | claim revision 1 | 4 | COMPLETO-RECORRIDO (R3) |
| 4 | — | enter the independent count | `POST /bags/{id}/recount/` | `awaiting_third` or `awaiting_selection` | 5 | FALTANTE in web; COMPLETO-RECORRIDO by API (R4, R5) |
| 5 | W36 row | claim third (admin) | `POST /recounts/{id}/claim/ {role third}` | claim revision 3 | 6 | COMPLETO-RECORRIDO (R6, R7); web menu offers it when the state is `awaiting_third` |
| 6 | — | third count | `POST /bags/{id}/recount/` | `awaiting_selection` | 7 | FALTANTE in web; API R7 |
| 7 | — | adjudicate with reason | `POST /recounts/{id}/adjudicate/` | `resolved`, history `lab.adjudication` | — | FALTANTE in web; API R9–R11 |
| 8 | — | legacy independence attestation | `POST /recounts/{id}/independence-attestations/` | only for legacy frames | — | NO VERIFICADO (no legacy frame on demo) |

## Replay evidence (isolated stack `wbflows`, 2026-12-07)

Script `scratchpad/replay/a5/lab04.py`; QA policy and method `WBF-QA-…` from LAB-11 (`lab11.py`). Bag `B-2026W49-0818` (seed, `has_eggs: true`).

- **R1:** 1500 without confirmation → 409 `lab_confirmation_required`; with `confirmed_implausible` → 201 count `a1f3bdb9…`.
- **R2:** W36 list for entomologist, entomologist-2 and admin → 1 request `awaiting_second` (revision 0, result revision 1), no numbers. Supervisor → 403. `/recount-requests/` (author) → cause `implausible` with pinned rules and source proof. `state=awaiting_second` → 1; `state=bogus` → 400.
- **R3:** first counter claims → 409 `lab_recount_self`. Entomologist-2 claims `third` → 404 (no `recount.adjudicate`). Entomologist-2 claims `second` → 201. Admin claims `second` → 409 `lab_recount_claimed`.
- **R4:** recount without `method_version` → 400 `required`; unknown method → 409 `lab_qa_policy_changed`; first counter recounts → 409 `lab_recount_claim_required`.
- **R5:** entomologist-2 recounts 1300 with the policy's method → 201, `qa_state: awaiting_third` (difference 200 > max(10, 150)).
- **R6:** after their own observation, entomologist-2 can read the first count (1500). Entomologist-2 claims `third` → 404.
- **R7:** admin claims `third` → 201; admin recounts 1450 → 201 `awaiting_selection`.
- **R8:** admin `/recount-requests/` → `independent_qa` with three candidates (first 1500 no method, second 1300 and third 1450 with the method pin).
- **R9:** entomologist adjudicates → 404; unknown candidate → 409 `lab_recount_candidate_required`; reason "x" → 400 `void_reason_too_short`.
- **R10–R11:** admin adjudicates the third with `data-entry-error` → 201 `resolved` (revision 5). W36 shows `resolved` for all three users. Bag history: `bag.receive`, `lab.count` 1500, `lab.recount` second 1300, third 1450, `lab.adjudication` 1450.
- **After:** `/egg-counts/?code=` still shows value 1500 and `qa_state: null` (G3). ORM read: `DailyRecountSample` 0 (all demo counts were created today, so no closed day yet; G4).

## Lists, states and validations
- W36 list: server paging, filters `center`, `quadrant`, `code`, `state`, ordering by creation; rows never carry numbers (blind).
- States: `awaiting_second` → `awaiting_third` (strictly above tolerance) or `awaiting_selection` → `resolved`. Tolerances come from the QA policy pinned at claim time; a policy change mid-way → 409 `lab_qa_policy_changed`.
- Independence: the first counter, anybody who saw the number (`lab_recount_disclosed`) and the second counter (for the third) are refused. A reason of at least 10 characters with a catalog code is required to adjudicate.

## Mid-flow failures

| Failure | Behaviour | Evidence |
|---|---|---|
| Two people claim the same role | second → 409 `lab_recount_claimed` | R3; `test_lab_concurrency_114.py` |
| Policy or method changed after the claim | 409 `lab_qa_policy_changed` | R4 |
| Lost reply | same command UUID returns the saved body | `test_lab_concurrency_114.py::test_lost_reply_replays_exact_saved_next_and_reauthorizes_every_saved_subject` |
| Lab lock busy | 429 `lab_in_progress` with Retry-After | LAB-02 C6 |
| Permission missing | list 403; claim of third or adjudicate 404 | R2, R3, R9 |

## Tests that prove it

| Layer | File | Command | Result 2026-12-07 |
|---|---|---|---|
| Web | none for W36 (`grep W36\|recounts` in `web/src/**/*.test.*` finds nothing) | — | — |
| Backend | `test_lab_recounts_b_19.py` (incl. `test_blind_second_third_and_explicit_choice_retain_original_observation_and_population`, `test_third_observation_requires_strict_exact_difference_against_pinned_tolerances`), `test_lab_recounts_114.py`, `test_lab_concurrency_114.py`, `test_lab_api_114.py`, `test_lab_policy_114.py` | pytest in `wbflows-api-1`, DB `wbf_a`, `--reuse-db` | all pass (264 passed in the 15-file run) |

## Gaps found in this flow
- **LAB-04-G1:** W36 has no way to record the independent count or to adjudicate. Only list and claim call the API (`web/src/lab/W36Page.tsx`, `LabRowActions.tsx:13-36`); `POST /bags/{id}/recount/`, `/recounts/{id}/adjudicate/`, `/independence-attestations/` and `GET /recount-requests/` have no web caller (`docs/flows/inventory.md` orphan list). The design asks for "count and recount side by side" (`docs/web-screens.md:72`). Blocks integral test: yes (journey R3 recount). Production: yes. Destination: new issue (W36 recount entry and adjudication), or a checklist in #431 if the lead prefers.
- **LAB-04-G2:** recounts need a QA policy pointing to a verified `independent_qa` method; demo has none and there is no screen to set it (LAB-11-G1). Without it every claim fails with `lab_qa_configuration_unavailable` (`backend/lab/independent_qa/services.py:289-295`). Blocks integral test: yes. Destination: with LAB-11-G1.
- **LAB-04-G3:** the adjudicated value does not reach counts or dashboards: `/egg-counts/` keeps 1500 and W53 sums the latest first-pass result (`backend/analytics/entomology_selectors.py:118-126`, docstring "the same latest first-pass result"). It may be intended ("final selection cannot invent a value"), but then the chosen third value is only visible in history. Blocks integral test: no. Production: owner decision. Destination: owner question.
- **LAB-04-G4:** the daily random draw runs only for closed local days (`backend/lab/tasks.py:83-113`); all demo counts are from today, so W36 will show draws only after midnight (America/Merida). Blocks: no / no. Destination: #431 checklist (check W36 the next day).
- **LAB-04-G5:** the third count needs `recount.create` + `recount.adjudicate`; only the admin has both. If the admin ever saw the number (W72 export, LAB-03-G2; any numeric read is a disclosure) there is no eligible third person. Blocks integral test: yes if W72 ran first on the same bag. Destination: owner question.

## Data left on `wbflows`
- Bag `B-2026W49-0818`: count 1500 (entomologist, confirmed implausible), recount request `74bd7f30…` resolved: second 1300 (entomologist-2), third 1450 (admin), adjudicated to the third.
- `demo-entomologist-2` and `demo-admin` hold disclosure receipts for that bag.

## Questions for the owner
1. When the third count is chosen, should it replace the official count in W53 and the official reports, or only stay in the history?
2. Who may be the third counter and adjudicator: only the admin, or a lab lead role?
3. Is 5 random recounts per 100 counts per day (default) right for the pilot?
