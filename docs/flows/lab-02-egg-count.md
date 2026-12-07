# Flow LAB-02: egg count and validation (W35), blind QA and W53

- **Roles:** entomologist (web W35 `/lab/egg-counts`, history `/lab/count-history`); supervisor or admin (void a count); coordinator and entomologists read W53 `/dashboards/entomology`.
- **Goal:** each received bag in the queue gets one authoritative count. An implausible value needs an explicit confirmation. A wrong count is voided with a reason and replaced. The count feeds W53 at once. Independent QA keeps counts blind to people who may be asked to recount them.
- **Priority:** P1.
- **Status:** PARCIAL. Counting, the implausible guard, idempotency, void + replacement and the W53 effect are COMPLETO-RECORRIDO. W35 Vitest passes 25/25 and W53 passes 26/26. Two gaps remain. With the default profiles, a correction from the web is admin-only (G2). Blind QA silently hides every other author's count from all other entomologists, W53 included (G1).

## Diagram

```mermaid
sequenceDiagram
  actor E as Entomologist (W35)
  participant API as /api/v1
  actor V as Supervisor / Admin
  actor R as Other reader (W53)
  E->>API: GET /egg-counts/queue/?code&point&week
  E->>API: POST /bags/{id}/counts/ {command_id, value, expected_revision[, confirmed_implausible]}
  alt value > lab_count_plausibility_limit (1000) and not confirmed
    API-->>E: 409 lab_confirmation_required
  else
    API-->>E: 201 count (rules pinned), next bag in queue
  end
  V->>API: GET /egg-counts/{id}/void-context/, POST /egg-counts/{id}/void/ {reason_code, reason, expected_revision[, replacement]}
  E->>API: POST /bags/{id}/counts/ (replacement, expected_revision+1)
  R->>API: GET /dashboards/entomology/?week (blind_visible_counts applied)
  Note over R: author or non-recounter sees the count; another recount-eligible entomologist does not
```

## Steps

| # | Screen | Action | Endpoint | Effect | Next | Status · evidence |
|---|---|---|---|---|---|---|
| 1 | W35 queue | open the next received bag (filters code/point/week) | `GET /egg-counts/queue/` | bag with `expected_revision`, `has_eggs` flag | 2 | COMPLETO-RECORRIDO (C1) |
| 2 | W35 count form | enter the count; confirm when implausible | `POST /bags/{id}/counts/` | `EggCountAttempt` ordinal 1, rules pinned (limit 1000, sample 5/100) | 4 | COMPLETO-RECORRIDO (C2, C3) |
| 3 | W35 history | read counts (own, include voided) | `GET /egg-counts/?code&include_voided` | rows with `voided`, ordinal | 4 | COMPLETO-RECORRIDO (C4, C8) |
| 4 | W35 history "Correct" | void with reason code + reason (min 10), then replacement | `GET /egg-counts/{id}/void-context/`, `POST /egg-counts/{id}/void/` | revision 2, bag back in the queue | 2 | COMPLETO-RECORRIDO by API as supervisor (C6, C7); web needs `egg_count.read` + `egg_count.void`, admin only by default (G2) |
| 5 | W53 | dashboard week totals and blocks | `GET /dashboards/entomology/?week&group_by` | counted/positive/eggs change at once | DSH-01 | COMPLETO-RECORRIDO (C0, C9) |
| 6 | (any numeric read) | blind QA boundary and disclosure receipts | `blind_visible_counts` | author and non-recounters see; recount-eligible others do not | LAB-04 | COMPLETO-RECORRIDO (C5, D1); product effect in G1 |

## Replay evidence (isolated stack `wbflows`, 2026-12-07)

Scripts: `scratchpad/replay/b3/lab02.py`, `lab02b.py`, `w53keys.py`, `disc_orm.py`. The bag is `B-WBF3A-B10E2` from LAB-01 (week 2026-W50, Q-MER-03).

- **C0:** W53 (entomologist) 2026-W50 before: counted 0, eggs 0, missing 7.
- **C1:** queue item A with `expected_revision: 0`, `has_eggs: true`.
- **C2:** value 5000 without confirmation → 409 `lab_confirmation_required`. -1 → 400 `min_value`. `"12"` (string) → 400 `invalid`.
- **C3:** value 37 → 201 ordinal 1, rules pinned (`lab_count_plausibility_limit` 1000, `lab_recount_sample_per_100` 5, with version ids). The same command again → 201 with an identical body. A new command with revision 0 → 409 `lab_state_conflict` (`current_revision: 1`).
- **C4/C5:** the author sees `[37]`. `demo-entomologist-2` (holds `recount.create`) → count 0. `demo-admin` → 0. `demo-supervisor` `GET /egg-counts/` → 403.
- **C6:** supervisor `void-context` → 200 with the value. Void without `reason_code` → 400. Reason "x" → 400 `void_reason_too_short` (`min_length 10`). Unknown code → 400 `void_reason_code_unknown`. Valid void (`data-entry-error`) → 200 `current_revision 2` (after two 429 `lab_in_progress` retries). Entomologist void → 403.
- **C7:** the bag is back in the queue with `expected_revision: 2`. Count 41 → 201 ordinal 2, revision 3.
- **C8:** history with voided → `[(41, active), (37, voided)]`. Default list → `[41]`.
- **C9:** W53 2026-W50 (entomologist): counted 1, positive 1, eggs 37. After the correction: eggs 41. `demo-entomologist-2` sees counted 0 for the same week.
- **W53 W49 (seed data):** `demo-entomologist` counted 12 / eggs 226. `demo-coordinator` counted 12 / eggs 226. `demo-entomologist-2` counted 0 / eggs 0, with `missing_count` 78 in all three. `/egg-counts/` count: 157 for entomologist, 0 for entomologist-2.
- **D1 (ORM read):** numeric disclosure receipts: `demo-entomologist` 158 and `demo-regulatory` 158 (after the REG-01 export), `demo-entomologist-2` 0, `demo-admin` 0. `/lab-qa-policy/` → `availability: unavailable` (no QA policy configured, so no recount draws; LAB-04).

## Lists, states and validations
- Queue and history: server paging and filters (`code`, `point`, `week`, `include_voided`, author, method, dates, `qa_state`). Counts are strict non-negative JSON integers. Zero is a real count, distinct from "no count".
- Positive counts against a field `has_eggs=false` add a QA cause; there is no field egg count to compare (`backend/lab/README.md`).
- Void needs `reason_code` from the `void-reason` catalog plus a reason of at least 10 characters (`/me` limits).
- The count form keeps a local draft and recovers it after reload (`count-recovery.test.tsx`).

## Mid-flow failures

| Failure | Behaviour | Evidence |
|---|---|---|
| Lost reply | same `command_id` returns the stored body | C3 |
| Another person counted first | 409 `lab_state_conflict` with `current_revision` | C3; `W35Page.test.tsx` |
| Lab lock busy | 429 `lab_in_progress`, nothing written; the user retries | C6/C7 (2 retries each) |
| Session expired / reload | draft kept and offered back | `count-recovery.test.tsx` 3/3 |
| Permission missing | route refused (`requirePermission`), API 403 | C5; `web/src/lab/routes.tsx:38-56` |

## Tests that prove it

| Layer | File | Command | Result 2026-12-07 |
|---|---|---|---|
| Web | `src/lab/W35Page.test.tsx` (9), `count-a11y` (4), `count-recovery` (3), `count-value` (9); `src/dashboards/W53Page.test.tsx` (16), `W53Drill` (3), `w53-state` (7) | `cd web && npx vitest run <paths>` | 51/51 pass |
| Backend | `test_lab_counts_114.py` (4), `test_lab_recounts_114.py` (1), `test_lab_recounts_b_19.py` (13), `test_analytics_entomology_38.py` (17), `test_analytics_entomology_414.py` (4) | pytest in `wbflows-api-1`, DB `wbf_b`, `--reuse-db` | all pass (one run of 22 files: 473 passed, 6 errors only in `test_rule_contract.py`, see ADM-01) |
| E2E | `web/e2e/w-35.spec.ts`, `w-53.spec.ts` exist; not run here | — | — |

## Gaps found in this flow
- **LAB-02-G1:** blind QA hides every count of another author from every entomologist, with no sign that anything is hidden. `blind_visible_counts` excludes counts on bags in the reader's `recount.create` scope unless the reader authored, recounted or was disclosed them (`backend/lab/independent_qa/selectors.py:154-173`). The default entomologist profile holds `recount.create` (`backend/lab/permissions.py:20-29`). W53 applies the same filter and drops those readings from the totals (`backend/analytics/entomology_selectors.py:109-115`). The response has no "hidden" counter, so entomologist-2 sees 0 counted for W49 while entomologist-1 and the coordinator see 12. Blocks integral test: yes (two entomologists will report different figures). Blocks production: yes, unless this is the intended design. Destination: #431 (checklist: an owner decision on blind scope, plus a "some counts are hidden by QA" note in W35/W53).
- **LAB-02-G2:** with the default profiles, a count correction in the web is admin-only. `/lab/count-history` needs `egg_count.read` (`web/src/lab/routes.tsx:48-55`) and the "Correct" button needs `egg_count.void` (`web/src/lab/CountHistoryActions.tsx:14`). Entomologists lack `egg_count.void`; supervisors lack `egg_count.read` (`backend/organizations/defaults.py:190-196`). The supervisor can void only through the API (C6). Blocks integral test: yes for "the entomologist corrects a count". Destination: #431 (checklist: an owner decision on who corrects; adjust the defaults).
- **LAB-02-G3:** no QA policy is configured on demo and `/lab-qa-policy/` has no screen (orphan list in `inventory.md`), so recount draws never happen. Blocks: no for LAB-02; it is LAB-04 scope. Destination: #431 (checklist).
- **Data left on `wbflows`:** counts on `B-WBF3A-B10E2`: 37 (voided by `demo-supervisor`, reason `data-entry-error`) and 41 (current).

## Questions for the owner
- Should every entomologist be blind to the others' counts (today's default), or only the people drawn for a recount? Should W53 say "N counts hidden by quality control"?
- Who corrects a count: the entomologist who counted it, the supervisor or only the admin?
