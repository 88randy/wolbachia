# SUP-05: weekly risk categories import (W27)

- **Roles:** entomologist (W27, `risk_import.apply`); supervisor reads (`schedule.read`). Couriers receive the category on their tasks (sync `changes.assignments`). Scheduling itself is [SUP-04](sup-04-weekly-schedule.md).
- **Goal:** upload the week's CSV of block → category (low/medium/high, optional protocol), preview with coded row errors, apply once, and have the current task owners receive the new risk.
- **Priority:** P2.
- **Status:** COMPLETO-RECORRIDO (K0–K12) with W27 Vitest green.

## Diagram

```mermaid
sequenceDiagram
  actor E as Entomologist (W27)
  participant API as API
  actor C as Courier phone
  E->>API: POST /risk-category-import-uploads/ (multipart CSV)
  E->>API: POST /risk-category-imports/ {upload_id, week, source}
  API-->>E: preview rows + coded errors (no effects)
  E->>API: POST /risk-category-imports/{id}/apply/ {expected_revision}
  API->>API: append RiskCategoryVersion rows, task changes to owners
  C->>API: POST /field/sync/ {cursor} -> changes.assignments (category, source, protocol)
  E->>API: GET /risk-categories/?week&page&page_size&code&block&quadrant&ordering
```

## Steps

| # | Screen | Action | Endpoint | Effect | Next | Status · evidence |
|---|---|---|---|---|---|---|
| 1 | W27 | download template | client-side (`web/src/scheduling/risk-template.ts`) | CSV header | upload | COMPLETO-AUTO (Vitest) |
| 2 | W27 | upload file | `POST /risk-category-import-uploads/` (`use-risk-import.ts`) | 201 `upload_id`; `.txt` → 400 `csv_required` | preview | COMPLETO-RECORRIDO (K2, K5, K6) |
| 3 | W27 | preview | `POST /risk-category-imports/ {upload_id, week, source}` | rows + errors; list unchanged | apply | COMPLETO-RECORRIDO (K3, K7, K7b) + Vitest "W27 coded row errors block apply without losing valid preview rows" |
| 4 | W27 | apply | `POST /risk-category-imports/{id}/apply/ {expected_revision}` | 200; replay returns the same application | list | COMPLETO-RECORRIDO (K8, K9, K9b) + Vitest "W27 preview keeps the URL week and applies the same import identity on explicit retry" |
| 5 | W27 list | read week | `GET /risk-categories/?week&page&page_size=25&code&ordering` (`scheduling-queries.ts:140-161`) | 2 rows with source, protocol, revision, `created_by_name` | — | COMPLETO-RECORRIDO (K10) + Vitest "W27 exposes persisted provenance and forwards block and quadrant filters" |
| 6 | phone | pull delta | `POST /field/sync/ {cursor}` | 16 task changes with `category high`, source, protocol | P10 | COMPLETO-RECORRIDO (K11); rendering NO VERIFICADO |

## Replay evidence (isolated stack `wbflows`, 2026-12-07)

Script `sup05.py` (scratchpad `replay/b4`). `demo-entomologist-2`, week 2026-12-07.

- **K0:** W27 empty for the week before the import; supervisor-2 reads 200, upload 403. Courier-4's Q-MER-05-B1 tasks had no category.
- **K2–K4:** bad CSV → preview errors `invalid_category` (row 3), `unsafe_cell` (row 4, `=SUM(1)`), `block_inaccessible` (NO-SUCH-BLOCK), `duplicate_block` (row 6); apply → 409 `import_has_errors`.
- **K5:** `.txt` → 400 `csv_required`; wrong columns → preview error `invalid_columns`.
- **K6–K9:** valid CSV (B1 high + protocol, B2 medium); stale apply → 409 `stale_revision`; apply 200; replay → same application.
- **K10:** list 2 rows; `ordering` works; a mid-week `week` normalizes to Monday.
- **K11:** courier-4 delta: 16 task changes carrying the category.
- **K12:** next week empty.
- **Data left:** risk categories week 2026-12-07: Q-MER-05-B1 high (with protocol), Q-MER-05-B2 medium (`official_import`); 4 uploads; 2 import previews (one with errors).

## Lists, states and validations
- **List:** server paging (25), filters `week, code, block, quadrant`, sorts `block__code, category, created_at` (`risk-table.ts`).
- **CSV:** 1 MB, 5000 rows; categories low/medium/high; sources `official_import` / `company_rule`; formula prefixes refused without echo (`backend/scheduling/csv_import.py`).
- **No delete:** a correction is a new import that appends versions.

## Mid-flow failures

| Failure | Behaviour | Evidence |
|---|---|---|
| Upload authority lost between upload and preview | no preview created | Vitest "W27 does not create a preview after upload authority changes" |
| Scope lost / policy changed before apply | nothing partially applied | `test_scheduling_b_12.py::test_invalid_import_scope_loss_and_policy_mismatch_never_partially_apply` |
| Double click / retry on apply | same application, no duplicate changes | K9b; `test_preview_has_no_effects_apply_replay_preserves_versioned_source` |
| Courier offline | delta waits on the feed | `test_import_delivers_changed_risk_to_current_task_owner_once` |

## Tests that prove it

| Layer | File | Command | Result 2026-12-07 |
|---|---|---|---|
| Web | `src/scheduling/w27.test.tsx` (6) | shared vitest run (see SUP-02) | pass |
| Backend | `test_scheduling_b_12.py` (`test_csv_formula_cells_are_rejected_without_echoing_attacker_text`, `test_csv_limits_duplicates_and_invalid_input_have_coded_errors`, `test_csv_row_and_field_caps_prevent_unbounded_preview`, `test_import_delivers_changed_risk_to_current_task_owner_once`) | pytest `wbflows-api-1`, `wbf_b` | pass |

## Gaps found in this flow
- **SUP-05-G1:** the seed has no risk categories for the current week; the integral test must import first (K0). Blocks integral test: yes, unless the script includes the import. Production: no. Destination: #431 (test script step).
- **SUP-05-G2:** `company_rule` is only a source choice; there is no rule-based category generator and no undo except a new import. Blocks: no / no. Destination: backlog.
- **Phone (NO VERIFICADO, #431):** risk badge and protocol on P10 tasks after the delta.

## Questions for the owner
1. Who produces the "company rule" categories: a person through the same CSV, or should the system derive them?
