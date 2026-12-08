# PEO-04: evaluations and rubrics (W51)

- **Roles:** the design gives W51 to supervisor and coordinator (`docs/web-screens.md:87`); by default only admin holds `evaluation.create`, `evaluation.read` and `training.manage`. The courier only sees their own evaluations on P30 (FLD-19).
- **Goal:** an evaluator scores a courier on a versioned rubric (Presentation, Execution, Coverage plus critical checks); the server computes the result; a wrong sheet is corrected or voided with a reason; after three low results in a row human resources is told.
- **Priority:** P2.
- **Status:** PARCIAL. Creating an evaluation and reading history, attempts and notice policies are COMPLETO-RECORRIDO (E1, E3–E9) with Vitest 19/19 and pytest 36/36. Rubric creation, correction, void and the notice policy work only through the API (E2, E7, E10, E11): W51 has no form for them and still says the API cannot correct (PEO-04-G1, G2). The "third low result" notice is produced but never delivered (G4). Supervisor and coordinator get 403 (G3).

## Diagram

```mermaid
sequenceDiagram
  actor E as Evaluator (W51)
  participant API as /api/v1
  actor HR as Notice recipient
  E->>API: GET /evaluation-rubrics/, GET /evaluation-rubrics/{id}/versions/
  E->>API: POST /evaluations/ {subject, center, quadrant, rubric_version, section_scores, critical_responses, observed_at}
  API-->>E: result {outcome pass|low|critical_failure|incomplete, score, completion_sequence}
  opt 3rd adverse completed result in a row
    API->>API: TrainingNoticeCause third_adverse; route from notice policy (center/quadrant)
    API-->>HR: TrainingNoticeIntent, publication "delivery_unavailable" (never a Notification)
  end
  E->>API: GET /evaluations/{id}/correction-frame/ -> POST /revisions/ or /void/ (API only)
  E->>API: GET /evaluations/?subject&include_voided, GET /evaluations/{id}/attempts/, GET /users/{id}/evaluation-notices/
```

## Steps

| # | Screen | Action | Endpoint | Effect | Next | Status · evidence |
|---|---|---|---|---|---|---|
| 1 | W51 | pick rubric and version (`evaluations/RubricLookup*.tsx`, `evaluation-query.ts`) | `GET /evaluation-rubrics/`, `GET /evaluation-rubrics/{id}/versions/` | seed `EV-MER-RELEASE` v1: weights 20/50/30, pass 80, checks `safe_handling`, `correct_point` | 2 | COMPLETO-RECORRIDO (E1) |
| 2 | (none) | create a rubric and publish a version | `POST /evaluation-rubrics/`, `POST /evaluation-rubrics/{id}/versions/` | rubric + version; weights must add to 100 | — | API COMPLETO-RECORRIDO (E2); web FALTANTE (G2) |
| 3 | W51 sheet | score and submit (`EvaluationCapture.tsx`, `use-evaluation-command.ts`) | `POST /evaluations/` | server result and `completion_sequence` | 4 | COMPLETO-RECORRIDO (E4, E5) + Vitest `W51Page.test.tsx` 15/15 |
| 4 | (system) | third adverse completed result | `people/notices.py` | cause `third_adverse`; without a policy `recipient_unconfigured`, with one `delivery_unavailable` | — | ROTO (E6–E8, G4) |
| 5 | (none) | notice policy (recipient per context) | `POST /evaluation-notice-policy/versions/`; W51 only lists policies (`notice-query.ts`) | route + reroute of pending causes | — | API COMPLETO-RECORRIDO (E7); web FALTANTE (G2) |
| 6 | W51 history | list, attempts, notice outcomes (`EvaluationHistory.tsx`, `EvaluationAttempts.tsx`) | `GET /evaluations/?subject&include_voided`, `GET /evaluations/{id}/attempts/`; W51 does not call `/users/{id}/evaluation-notices/` | voided rows struck through with reason and author (`use-evaluation-void.ts`) | — | COMPLETO-RECORRIDO (E9, E11) |
| 7 | W51 history | "Correct or void" (`EvaluationCorrectionGap.tsx`) | disabled button + text "the API does not expose the completion sequence" | nothing | — | FALTANTE (G1); the API does it (E10, E11) |

## Replay evidence (isolated stack `wbflows`, 2026-12-08)

Script outside git: `scratchpad/replay/a6/people2.py`, `notices.py` (logs `people2.log`, `notices1.log`, `notices2.log`). Evaluator demo-admin; subject the wbf courier `wbf-a6-85812c`; context Q-MER-01 of C-DEMO-01.

- **E1:** one rubric `EV-MER-RELEASE`; version weights `{presentation 20, execution 50, coverage 30}`, `pass_threshold 80`, `critical_checks [safe_handling, correct_point]`.
- **E2:** `POST /evaluation-rubrics/` `WBF-A6-85812c` → 201; version (30/40/30, 75, `ppe_used`) → 201; weights adding to 120 → 400 `validation_error`.
- **E3:** `GET /evaluation-notice-policy/` → 0 policies in the demo.
- **E4:** three evaluations scored 50, 55, 40 → 201 each, `outcome low`, `completion_sequence` 1, 2, 3.
- **E5:** critical checks left `null` → 201 `outcome incomplete` (does not count); only one section → 400 `section_scores: incomplete_observation`.
- **E6:** `/users/{id}/evaluation-notices/` → one cause, `adverse_count 3`, publications `recipient_unconfigured` (no policy).
- **E7:** policy published through the API (recipient demo-admin's membership, reroute the cause) → 201 `rerouted_cause_ids [cause]`; publication → `delivery_unavailable`, `has_intent true`, `is_published false`.
- **E8:** demo-admin's inbox has no `training.*` notice; the database has 0 `training.*` notifications.
- **E9:** list by subject → 4 rows (keys `current, is_voided, void, rubric_version_number…`); detail 200 with the pinned rubric version; attempts 1.
- **E10:** `correction-frame` → `{expected_revision 1, expected_completion_sequence 3}`; revision to 92/92/92 → 201 rev 2 `pass`; the same frame again → **429 `sync_in_progress`** instead of a 409 conflict (G5).
- **E11:** void with "short" → 400; with a 10+ character reason → 201; `include_voided=true` shows the voided row and the corrected one as `pass`.
- **E12:** the cause becomes `superseded` (the streak is broken by the corrected pass).
- **E13:** demo-supervisor and demo-coordinator: `GET /evaluations/` and `GET /evaluation-rubrics/` → 403.

## Lists, states and validations
- Every section must be present (`null` = not observed); scores 0–100; critical checks true/false/null; a missing critical answer gives `incomplete`, which neither counts nor resets the streak (`backend/people/README.md`).
- Rubric weights must form a complete coherent policy (E2); default 20/50/30 and 80 are technical defaults, not approved values (README).
- History: server paging, `include_voided`, center/quadrant/subject filters; a filter of another route is `unsupported_filter`.
- W51 keeps the draft in memory, retires it when scope is lost, and never re-sends a failed command automatically (Vitest).

## Mid-flow failures

| Failure | Behaviour | Evidence |
|---|---|---|
| Command fails | input kept; a deliberate review is needed before another send | Vitest "a failed immutable command retains input…" |
| Scope or organization changes mid-form | draft fields retired, late success ignored | Vitest "late mutation success cannot publish…", "a denied observation retires private draft fields…" |
| Two corrections at once | one wins; the second answered 429 in E10 (see G5) | `tests/test_people_concurrency_101.py` |
| Create-only evaluator | sees the receipt, never private history or notices | Vitest "a create-only user sees their receipt…" |
| No notice policy | W51 shows "recipient not configured" without claiming delivery | Vitest "an authorized empty notice-policy page…" |

## Tests that prove it

| Layer | File | Command | Result 2026-12-07 |
|---|---|---|---|
| Web | `src/people/evaluations/W51Page.test.tsx`, `evaluation-domain.test.ts` | `cd web && npx vitest run src/people/evaluations` | 15/15, 4/4 pass |
| Backend | `test_people_b_03.py` (18), `test_people_read_frames_334.py` (16), `test_people_notice_followups_413.py` (3) | pytest in `wbflows-api-1`, DB `wbf_a`, `--reuse-db` | all pass (232/232 run) |

## Gaps found in this flow
- **PEO-04-G1:** W51 still claims an evaluation cannot be corrected. `EvaluationCorrectionGap.tsx` renders a disabled "Correct or void" button with `evaluations.history.correctionGap` ("The API does not expose the current global completion sequence…", `packages/i18n/src/locales/en/evaluations.ts:85-86`), but `GET /evaluations/{id}/correction-frame/` exists since #334 and revise/void work (E10, E11). Same as the 12-01 audit. Blocks integral test: no. Production: yes (a mistyped sheet stays and can trigger the HR notice). Destination: backlog (W51 correct/void with reason).
- **PEO-04-G2:** rubrics and notice policies can be created only through the API. No web file posts to `/evaluation-rubrics/`, `/evaluation-rubrics/{id}/versions/` or `/evaluation-notice-policy/versions/` (W51 only reads them; inventory "orphan endpoints"). The 12-01 audit said "rubrics only via seed": now the API is proven (E2), the UI is still missing. Blocks: no / yes (no rubric change and no HR recipient without a developer). Destination: backlog.
- **PEO-04-G3:** the profiles the design names for W51 cannot open it. Supervisor and coordinator hold only `training.read` (`backend/organizations/defaults.py:192,262`); `evaluation.*` and `training.manage` are admin-only (`PEOPLE_ADMIN_CODES`, `defaults.py:118`). E13: 403. Fixable per organization in W65. Blocks: no / no. Destination: owner question; backlog.
- **PEO-04-G4:** the "third low result" notice reaches nobody: cause and intent are written, publication `delivery_unavailable`, no `Notification` (E7, E8; `backend/people/notices.py:220-258`). The 12-01 audit said "no producer": the producer now exists, delivery does not. Blocks integral test: yes (HR notice step). Production: yes. Destination: the new issue proposed for SUP-07-G1 (deliver incident and training intents).
- **PEO-04-G5:** a second correction with an already-used frame answered 429 `sync_in_progress` instead of 409 (E10). The first command's people transaction lock was apparently still held; the client cannot tell "retry" from "stale". Blocks: no / no. Destination: backlog (verify and map to `people_state_conflict`).

## Data left on `wbflows`
- Rubric `WBF-A6-85812c` with version 1 (visible in the W51 rubric picker).
- Five evaluations of `wbf-a6-85812c` (one corrected to pass, one voided, one incomplete), one `third_adverse` cause (superseded) with one intent.
- Notice policy version 1 for Q-MER-01 of C-DEMO-01, recipient demo-admin (the first policy in the demo).

## Questions for the owner
- Should supervisor and coordinator evaluate by default (the design says yes)?
- Who receives the "three low results" notice per center: the admin, a human-resources user, or the supervisor?
