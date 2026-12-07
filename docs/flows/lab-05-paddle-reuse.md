# LAB-05: recycled egg paddles (W37)

- **Roles:** entomologist (W37 `/lab/paddles`, `egg_paddle.reuse`, plus `field.upload`; the reuse step also needs `inventory.reconcile`, which the entomologist profile lacks); admin holds all three. Warehouse and supervisor: 403.
- **Goal:** a physical paddle with its own code is registered from a stock piece, bound to the bag of each check, and after a negative, QA-cleared result it is washed and dried with photo evidence and returned to stock, at most `max_paddle_reuses` (0..2) times. W37 lists registered paddles with their use number; a third use is not offered.
- **Priority:** P2.
- **Status:** FALTANTE. W37 is list-only (`web/src/lab/W37Page.tsx`). Registration, binding and reuse exist only in the API and none can run on demo data: the seeded paddle supply is lot-tracked, while registration needs a piece-tracked unit (LAB-05-G2). Backend behaviour is COMPLETO-AUTO (`test_lab_recounts_b_19.py`). The list and the validation edges were replayed (P0–P5).

## Diagram

```mermaid
sequenceDiagram
  actor E as Entomologist (W37)
  participant API as /api/v1
  E->>API: GET /egg-paddles/?code&ordering (W37 list)
  E-->>API: POST /field/uploads/ (photo, unbound) (no web)
  E-->>API: POST /egg-paddles/ {code, piece_id, source_movement_id, location_id, evidence_ids} (no web)
  Note over API: needs a piece with balance 1 at that location
  E-->>API: POST /egg-paddles/{id}/bindings/ {bag_id, issue_movement_id, evidence_ids} (no web)
  Note over API: issue movement must be the courier's real supply use or credit for that check
  E-->>API: POST /egg-paddles/{id}/reuses/ {binding_id, washed_at, dried_at, method_version, destination_location_id, source_movement_id, revisions, evidence_ids} (no web)
  API-->>E: stock return of the same piece; reuse count +1
```

## Steps

| # | Screen | Action | Endpoint | Effect | Next | Status · evidence |
|---|---|---|---|---|---|---|
| 1 | W37 | list paddles, filter by code, sort | `GET /egg-paddles/` (`lab-lists.ts:90-100`) | empty on demo | 2 | COMPLETO-RECORRIDO (P0) |
| 2 | — | register a paddle from a piece | `POST /egg-paddles/` | needs piece identity + photo | 3 | FALTANTE in web; API refuses on demo data (P1–P3; G2) |
| 3 | — | bind the paddle to a check's bag | `POST /egg-paddles/{id}/bindings/` | issue movement proved by the courier's supply use | 4 | FALTANTE in web; NO VERIFICADO live |
| 4 | — | wash, dry, return to stock | `POST /egg-paddles/{id}/reuses/`, `GET …/reuses/` | needs negative selected result, closed-day draw resolved, QA policy reuse method (LAB-11) | — | FALTANTE in web; NO VERIFICADO live; COMPLETO-AUTO backend |
| 5 | W19 labels | print a paddle label | `GET /egg-paddles/` (`inventory/labels/label-query.ts:95`) | lists registered paddles only | — | depends on step 2 |

## Replay evidence (isolated stack `wbflows`, 2026-12-07)

Script `scratchpad/replay/a5/lab05.py`. QA policy (revision 1) with reuse method `WBF-QA-…` from LAB-11.

- **P0:** entomologist `GET /egg-paddles/?ordering=-created_at` → 200, 0 rows. Supervisor → 403. Warehouse → 403.
- **P1:** supply `S-MER-PADDLE` has `identity_kind: lot`, unit `piece`; lot `L-MER-PADDLE` available at LOC-MER-01 with 21 movements, all `piece_id: null`.
- **P2:** photo upload, unbound → verified.
- **P3:** register with a non-existent piece → 404. Empty `evidence_ids` → 400 `min_length`. Warehouse → 403.
- **P4:** reuses of an unknown paddle → 404.
- **P5:** `/lab-qa-policy/` → `qa_availability` and reuse configured after LAB-11.

## Lists, states and validations
- W37 list: server paging and ordering by `created_at`; exact `code` filter (`backend/lab/independent_qa/serializers.py:252-256`).
- Registration: the source movement must be +1 of the same piece at that location with balance 1, unit identity `piece`; code and piece unique (`backend/lab/independent_qa/paddles.py:284-309`).
- Reuse: negative selected result, closed-day draw and every QA obligation resolved (`lab_draw_unassessed`, `lab_recount_pending`, `lab_paddle_positive_result`), wash ≤ dry ≤ now with offsets, the configured reuse limit (`lab_paddle_reuse_limit`) and the QA policy reuse method (`paddles.py:444-600`).

## Mid-flow failures

| Failure | Behaviour | Evidence |
|---|---|---|
| Two people reuse the same paddle | one winner, atomic evidence | `test_lab_concurrency_114.py::test_result_correction_and_reuse_keep_one_physical_winner_and_atomic_evidence` |
| Late correction after treatment | material stays `awaiting_material`, no new cycle | `test_lab_recounts_b_19.py::test_actual_positive_return_is_not_credited_twice_and_late_draw_blocks_treated_material` |
| Permission missing | 403 | P0, P3 |

## Tests that prove it

| Layer | File | Command | Result 2026-12-07 |
|---|---|---|---|
| Web | none for W37 | — | — |
| Backend | `test_lab_recounts_b_19.py::test_forward_paddle_three_real_consumed_cycles_credit_only_first_two_and_preserve_b10`, `::test_actual_positive_return_is_not_credited_twice…`, `test_lab_concurrency_114.py`, `test_lab_api_114.py` | pytest in `wbflows-api-1`, DB `wbf_a` | all pass (264 passed in the 15-file run) |

## Gaps found in this flow
- **LAB-05-G1:** W37 is list-only. No web caller for `POST /egg-paddles/`, `/bindings/`, `/reuses/` (`docs/flows/inventory.md` orphan list; `web/src/lab/W37Page.tsx`). Blocks integral test: yes if paddle reuse is in the script. Production: yes if the lab reuses paddles. Destination: new issue (lab QA and configuration screens, with LAB-04-G1 and LAB-11-G1).
- **LAB-05-G2:** the demo paddle supply is lot-tracked (`S-MER-PADDLE`, `identity_kind: lot`), so no paddle can ever be registered (`lab_paddle_identity_unproven` requires a piece, `backend/lab/independent_qa/paddles.py:294-301`). Production needs a piece-tracked paddle supply, labels per paddle, and couriers who scan the paddle piece at placement so the binding can prove the issue. Blocks integral test: yes (data). Destination: #431 checklist (seed a piece-tracked paddle supply) + owner question.
- **LAB-05-G3:** the reuse step also requires `inventory.reconcile`, which the default entomologist profile does not have (`docs/flows/inventory.md` roles table), so only the admin could complete a reuse. Blocks: no today (no screen). Destination: owner question.

## Data left on `wbflows`
- One verified unbound photo upload by `demo-entomologist`. No paddle registered.

## Questions for the owner
1. Will the lab really wash and reuse negative paddles in the pilot? If not, W37 can stay a list and G1/G2 go to backlog.
2. If yes: does each paddle get its own label (piece tracking) and who records the wash/dry and return to stock (entomologist or warehouse)?
3. Maximum reuses per paddle: 2 (design says "a third use is not offered")?
