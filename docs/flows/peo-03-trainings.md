# PEO-03: trainings and certifications (W50), eligibility reaching the phone

- **Roles:** admin (W50 `/people/trainings`, `training.manage`); supervisor and coordinator read it (`training.read`); courier receives the result on the phone (bootstrap `eligibility`). The courier's own P30 screen is FLD-19.
- **Goal:** an admin defines courses (versions with validity and the actions they enable), requires a course for an action in a center or quadrant, records each person's certificate with verified evidence, and the phone knows, offline, whether the courier may perform that action. Expired or revoked certificates stop qualifying and someone is told.
- **Priority:** P2.
- **Status:** PARCIAL. Course and version publication, certificate issue with evidence, the eligibility read and its arrival on the phone (eligible, then expired) are COMPLETO-RECORRIDO (T1–T9, C1–C3, X1–X3) with Vitest 20/20, node 10/10 and pytest 38/38. Revocation works only through the API: W50 has no revoke action (PEO-03-G1). The expiry notice now has a producer, but it stops at an intent and reaches nobody (PEO-03-G2). The 12-01 audit items "certificates could not be revoked" and "expiry notice had no producer" are therefore only half fixed.

## Diagram

```mermaid
sequenceDiagram
  actor A as Admin (W50)
  participant API as /api/v1
  participant B as Celery beat (maintain_training_notices, 300 s)
  participant M as Courier phone
  A->>API: POST /trainings/, POST /trainings/{id}/versions/ {validity_seconds, enabled_actions, effective_from}
  A->>API: POST /training-requirements/{action}/versions/ {center, quadrant, acceptable_versions}
  A->>API: POST /field/uploads/ -> PUT content -> finalize (evidence)
  A->>API: POST /users/{subject}/trainings/ {center, quadrant, training_version, valid_from, valid_to, evidence_ids, issuer_reference, attestation}
  A->>API: GET /users/{subject}/eligibility/?action&center&quadrant
  M->>API: GET /field/bootstrap/ -> eligibility[] {action, training_eligible, blockers, valid_until, next_change_at}
  M->>M: release gate (P18) / lifecycle guard read the local copy
  opt certificate expires
    B->>API: record_expiry -> TrainingNoticeCause certification_expired -> intent, publication "delivery_unavailable"
  end
  A->>API: POST /users/{subject}/trainings/{id}/revoke/ (API only, no W50 control)
```

## Steps

| # | Screen | Action | Endpoint | Effect | Next | Status · evidence |
|---|---|---|---|---|---|---|
| 1 | W50 courses | list and versions (`trainings/training-query.ts`) | `GET /trainings/`, `GET /trainings/{id}/versions/` | seed course `TR-MER-RELEASE` v1: 90 days, `release.record` | 2 | COMPLETO-RECORRIDO (T1) |
| 2 | W50 | new course, publish version (`TrainingCreate.tsx`, `TrainingPublish.tsx`) | `POST /trainings/`, `POST /trainings/{id}/versions/` | immutable version; `expected_revision` CAS | 3 | COMPLETO-RECORRIDO (C1–C3) |
| 3 | W50 requirements | list, publish (`RequirementList.tsx`, `requirement-command.ts`) | `GET /training-requirements/`, `POST /training-requirements/{action}/versions/` | per center/quadrant pins of acceptable versions | 4 | list COMPLETO-RECORRIDO (T2); publish COMPLETO-AUTO only (Vitest `requirement-input.test.ts`; not replayed: it would change every demo courier's eligibility) |
| 4 | W50 person record | find a person (`PersonTrainingSearch.tsx` → `GET /users/operational/`), evidence upload (`certificate-evidence.ts`), issue certificate (`certification-command.ts`) | `/field/uploads/…`, `POST /users/{subject}/trainings/` | certificate rev 1; same command replays the same id | 5 | COMPLETO-RECORRIDO (T4, T5) + Vitest `certificate-evidence.test.ts` 4/4 |
| 5 | W50 person record | eligibility for an action and context (`EligibilityResult.tsx`, `use-eligibility-boundary`) | `GET /users/{subject}/eligibility/?action&center&quadrant` | `training_eligible`, `blockers`, `valid_until`, `next_change_at`; refreshed at the boundary | 6 | COMPLETO-RECORRIDO (T3, T6, X1) + Vitest `use-eligibility-boundary.test.tsx` 2/2 |
| 6 | phone | bootstrap / sync | `GET /field/bootstrap/` `eligibility[]` (`backend/people/projections.py:66-130`) | one row per required (action, center, quadrant) in the courier's scope | 7 | COMPLETO-RECORRIDO (T3, T6, X2); node `training-projections.test.ts` 5/5 |
| 7 | phone P18 / lifecycle | gate the action (`mobile/src/features/releases/domain.ts:51-61`, `ovitrap-lifecycle/training-guard.ts`) | server re-checks `release.record` only (`backend/releases/handlers.py:84-102`, `release_training_invalid`) | — | — | NO VERIFICADO on the device; server rule in [fld-10-record-release.md](fld-10-record-release.md) |
| 8 | (system) | certificate expires | beat `maintain_training_notices` → `record_expiry`, `publish_notice` (`backend/people/notices.py:220-258,396-425`) | cause + intent; publication `delivery_unavailable`; no `Notification` | — | ROTO (X3, G2) |
| 9 | W50 | revoke a certificate | `POST /users/{subject}/trainings/{id}/revoke/`, `GET …/revocations/` | revocation fact, certificate rev 2 | — | API COMPLETO-RECORRIDO (T8); web FALTANTE (G1) |

## Replay evidence (isolated stack `wbflows`, 2026-12-08)

Scripts outside git: `scratchpad/replay/a6/people1.py`, `people3.py`, `notices.py` (logs `people1.log`, `people3.log`, `notices2.log`). Subject: the wbf courier `wbf-a6-85812c` (center C-DEMO-01, all quadrants). Context: the seed requirement for `release.record` in quadrant `2dcbadba…` (Q-MER-01).

- **T1:** `GET /trainings/` → `TR-MER-RELEASE` rev 1; version: 7 776 000 s (90 days), `enabled_actions [release.record]`, active.
- **T2:** six `release.record` requirements (one per seeded quadrant).
- **T3:** eligibility before → `training_eligible false`, `blockers [certification_missing_or_expired]`; the phone bootstrap carries 4 `eligibility` rows (the quadrants in the courier's scope), all false.
- **T4:** evidence upload 201 → 204 → 200 `verified`; certificate `valid_to` = now + 4 min → 201 rev 1; the same command again → 201, same id.
- **T5:** `valid_to` before `valid_from` → 400 `valid_to: invalid_validity`; an unknown evidence id → 409 `people_state_conflict`.
- **T6:** eligibility → `true`, `valid_until` = `next_change_at` = the certificate end; the phone bootstrap row for that quadrant turns `true` with the same `valid_until`, the other three stay false.
- **T7–T8:** second certificate (30 days) → 201; `GET /users/{id}/trainings/` count 2 (keys include `revoked_from`); revoke through the API → 201 rev 2; stale revision → 409; `…/revocations/` lists it; eligibility now lists the revocation and still qualifies through the short certificate.
- **T9:** supervisor and coordinator: list courses 200, person certificates 200, create course 403; entomologist: 403 on all three.
- **C1–C3:** new course `WBF-A6-85812c` → 201; same code → 409; version (30 days, action `wbfa6.replay`) → 201; stale `expected_revision` → 409; duplicate action → 400.
- **X1–X3 (after 00:09:11):** beat run 00:12:07 → `expiries_observed 1, causes_observed 2`. Eligibility → `false`, `certification_missing_or_expired`; the phone bootstrap row is false again. `TrainingNoticeCause certification_expired` with 1 intent and publications `delivery_unavailable` ×2; `Notification` with code `training.*` in the whole database: 0.

## Lists, states and validations
- Server paging for courses, versions, requirements and certificates; certificate lists filter by center/quadrant, `training_version`, `proof`; a filter of another route is `unsupported_filter` (`backend/people/README.md`).
- Every write carries `command_id` + `expected_revision`; an exact retry replays the receipt, a changed body conflicts.
- Evidence must be a verified, unbound upload of the same actor; the certificate start may be in the past, the end must follow it.
- W50 shows the certificate end and the revocation instant (`certificate-columns.ts:23-26`), but has no expiring-soon list or counters (W50 README "Design deviations").

## Mid-flow failures

| Failure | Behaviour | Evidence |
|---|---|---|
| Two admins write the same course | second gets 409 | C2; `tests/test_people_concurrency_101.py` |
| Certificate expires while the phone is offline | the phone's copy carries `valid_until` / `next_change_at`; the gate uses them | T6; node `training-domain.test.ts` |
| Upload incomplete | certificate refused | T5; `certificate-evidence.test.ts` |
| Scope change while editing | drafts kept in still-authorized contexts, stale commands dropped | W50 README; Vitest `W50Page.test.tsx` 9/9 |
| Eligibility captured at sync | the receipt pins what the server saw | `tests/test_eligibility_receipt_capture_360.py` |

## Tests that prove it

| Layer | File | Command | Result 2026-12-07 |
|---|---|---|---|
| Web | `src/people/trainings/W50Page.test.tsx`, `certificate-evidence.test.ts`, `requirement-input.test.ts`, `training-input.test.ts`, `use-eligibility-boundary.test.tsx` | `cd web && npx vitest run src/people/trainings` | 9/9, 4/4, 2/2, 3/3, 2/2 pass |
| Mobile | `test/training-domain.test.ts`, `training-loader`, `training-projections`, `training-remote`, `training-ui` | node test runner (brief command) | 2/2, 1/1, 5/5, 1/1, 1/1 pass |
| Backend | `test_people_b_03.py` (18), `test_people_read_frames_334.py` (16), `test_people_concurrency_101.py` (2), `test_eligibility_receipt_capture_360.py` (2) | pytest in `wbflows-api-1`, DB `wbf_a`, `--reuse-db` | all pass (232/232 run) |
| E2E | `web/e2e/w-05.spec.ts` exists; not run here | — | — |

## Gaps found in this flow
- **PEO-03-G1:** W50 cannot revoke a certificate. The API works (T8) but no web file calls `/users/{id}/trainings/{id}/revoke/` or `/revocations/` (grep in `web/src/people/trainings`; inventory "orphan endpoints"). Blocks integral test: no. Production: yes (a wrongly issued or withdrawn certificate keeps qualifying). Destination: backlog (W50 revoke action with reason).
- **PEO-03-G2:** the expiry notice reaches nobody. `publish_notice` writes `TrainingNoticeIntent` and a publication `delivery_unavailable`, `not_published=True` (`backend/people/notices.py:220-258`); no code turns it into a `Notification` (X3: 0 rows). It is also routed only to the certificate holder (`notices.py:215-216`), so the admin gets no expiry alert, and W50 has no expiring list. Same family as SUP-07-G1. Blocks integral test: yes (expiry alert step). Production: yes. Destination: the new issue proposed for SUP-07-G1 (deliver intents as notifications), plus an owner decision on who is told.
- **PEO-03-G3:** the server enforces training only for `release.record` (`backend/releases/handlers.py:84-102`); `ovitrap.*` requirements are checked only by the phone's lifecycle guard when a requirement exists (`mobile/src/features/ovitrap-lifecycle/training-guard.ts:15-23`). W50 offers only `release.record` as a known action (`web/src/people/trainings/TrainingActionsField.tsx:7-8`); other keys are free text, so a typo (C2 accepted `wbfa6.replay`) creates a course that enables nothing. Blocks: no / no. Destination: backlog.
- **PEO-03-G4:** requirement publication was not replayed live (it changes every courier's eligibility in the demo). Destination: #431 (publish a requirement for a test center and watch the phone gate).

## Data left on `wbflows`
- wbf courier `wbf-a6-85812c`: certificate `a026f183…` (expired 00:09 UTC) and certificate `4e9e3566…` (revoked), two verified evidence uploads, one `certification_expired` notice cause with its intent.
- Course `WBF-A6-85812c` with version 1 (action `wbfa6.replay`, 30 days), visible in the W50 course list.

## Questions for the owner
- Who must be told when a certificate expires: the courier, their supervisor, the admin, or all?
- Which actions besides releases need a certificate (place, check, remove ovitraps), and must the server refuse them too?
