# Flow FLD-19: trainings and evaluation on the phone (P30)

- **Roles:** courier (mobile P30 "Capacitación", from the Help tab); admin issues certificates in W50 ([peo-03-trainings.md](peo-03-trainings.md)) and evaluations in W51 ([peo-04-evaluations.md](peo-04-evaluations.md)); supervisor reads certificates (`training.read`).
- **Goal:** the courier sees, offline, which actions they are qualified for and until when (from the bootstrap `eligibility`), their certificates (valid, future, expired, revoked) and the feedback of their evaluations, including corrections and voids. The explicit "Refresh" downloads certificates and evaluations through the API; nothing in P30 grants permission to work.
- **Priority:** P3.
- **Status:** PARCIAL. The qualification part reaches the phone and changes when an admin issues a certificate (T4–T6, COMPLETO-RECORRIDO) and the P30 logic is COMPLETO-AUTO (node 10/10). But with the default roles a courier holds neither `training.read` nor `evaluation.read`, so both P30 reads answer 403 and P30 can only show "Certificates require authorization" and "Private evaluations require authorization" (T0, T8; FLD-19-G1). The courier never sees their own certificates or evaluation feedback. On-device rendering is NOT VERIFIED.

## Diagram

```mermaid
sequenceDiagram
  actor A as Admin (W50 / W51)
  participant API as /api/v1
  participant M as Phone (DayStore SQLite)
  actor C as Courier (P30)
  A->>API: POST /users/{courier}/trainings/ (certificate) / POST /evaluations/ (sheet)
  M->>API: GET /field/bootstrap/ -> eligibility[] {action, center_id, quadrant_id, training_eligible, blockers, valid_until, next_change_at}
  C->>M: open P30: local eligibility rows + cached records first
  C->>M: Refresh (online)
  M->>API: GET /users/{self}/trainings/?proof=false (only if me.permissions has training.read)
  M->>API: GET /evaluations/?subject=self&include_voided=true (only if evaluation.read)
  API-->>M: 403 for a default courier (G1) -> denial notices
  M-->>C: qualification cards by action (no quadrant shown, G3), denial notices
```

## Steps

| # | Screen | Action | Endpoint | Effect | Next | Status · evidence |
|---|---|---|---|---|---|---|
| 1 | W50 (office) | admin issues a 30-day `TR-MER-RELEASE` certificate to the courier in one quadrant | `/field/uploads/…`, `POST /users/{id}/trainings/` | certificate rev 1 | 2 | COMPLETO-RECORRIDO (T4, T5); details in PEO-03 |
| 2 | (background) | phone downloads eligibility | `GET /field/bootstrap/` `eligibility[]` (`backend/people/projections.py`) | the row for that quadrant turns `training_eligible true` with `valid_until` | 4 | COMPLETO-RECORRIDO (T6) + node `training-projections.test.ts` 5/5 |
| 3 | W51 (office) | admin scores the courier | `POST /evaluations/` | evaluation `pass`, score 90 | 5 | COMPLETO-RECORRIDO (T7); details in PEO-04 |
| 4 | P30 (`features/training/P30Screen.tsx`) | open from Help → Training | none (reads SQLite first, `projection-state.ts:225-250`) | one card per eligibility row: action name, status, valid until (`QualificationCard.tsx:31-43`) | 5 | COMPLETO-AUTO (`training-domain.test.ts`, `training-ui.test.ts`); NOT VERIFIED on device; G3 |
| 5 | P30 "Refresh" | download own certificates and evaluations | `GET /users/{self}/trainings/?page=1&page_size=100&proof=false&ordering=-created_at`, `GET /evaluations/?subject=self&include_voided=true…` (`remote.ts:38-72`); each only when `me.permissions` holds the code (`projection-state.ts:244-245`, `remote.ts:77-78`) | courier: no request is sent, notices `trainings.mobile.trainingDenied` / `privateDenied` (`TrainingNotices.tsx:18-19`) | — | ROTO for the default courier (T0, T8; G1); with permissions COMPLETO-AUTO (`training-remote.test.ts` 1/1) |
| 6 | P30 cards | certificate and evaluation cards | none | certificate card shows "Certificate", valid from / until, state (no course name, G2); evaluation card shows outcome, observations, voids, no raw scores | — | COMPLETO-AUTO (`training-ui.test.ts`); unreachable for a default courier (G1) |

## Replay evidence (isolated stack `wbflows`, 2026-12-08)

Scripts outside git: `scratchpad/replay/b7/r1.py`, `r2.py`, `r3.py`, `r5.py`. Courier `demo-courier-4` (phone login); `demo-admin` and `demo-supervisor-2` (web).

- **T0:** courier-4 `me.permissions` has no `training.read` and no `evaluation.read` (`backend/organizations/defaults.py:172-185`, `COURIER_CODES`).
- **T3 (before):** bootstrap `eligibility` → 6 `release.record` rows (one per quadrant in scope): 2 true (earlier seed/replay certificates), 4 false with `certification_missing_or_expired`.
- **T4:** evidence upload 201 → 204 → 200 `verified`.
- **T5:** admin certificate for courier-4 in quadrant `12173d84…`, valid now−1 h to now+30 days → 201 rev 1 (`5cdc04c3…`).
- **T6:** new phone login, bootstrap → the `12173d84…` row is now `true`, `valid_until 2027-01-07T00:29:56Z`; the other rows unchanged.
- **T7:** admin evaluation of courier-4 (90/90/90, critical checks true) → 201; admin list shows it `outcome pass`, `score 90`.
- **T8:** courier `GET /users/{self}/trainings/…` → 403 `permission_denied`; `GET /evaluations/?subject=self…` → 403. The bootstrap has no certificate or evaluation keys either.
- **T9:** supervisor-2 reads courier-4's certificates → 200 (count 3); courier-4's evaluations → 403 (supervisor lacks `evaluation.read`, see PEO-04-G3).
- **T10:** a certificate row has `training_version_id` but no course code or name (keys: `center_id, created_at, id, quadrant_id, revision, revoked_from, subject_id, training_version_id, valid_from, valid_to`).

## Lists, states and validations
- Eligibility states (`domain.ts`, exact UTC half-open bounds): eligible, expired, future, withdrawn (revoked), unavailable; an elapsed `next_change_at` never keeps a qualification.
- Remote reads: first page of 100, newest first; when the server sends `next`, P30 shows "Showing the first authorized records…" (`trainings.mobile.partial`).
- Cached certificates omit issuer and evidence; evaluation feedback keeps revision, predecessor, author, observations and void, never raw section scores.
- "Refresh" shows a loading state on the button; storage or read errors keep the last view for the same owner and session.

## Mid-flow failures

| Failure | Behaviour | Evidence |
|---|---|---|
| No network | P30 opens from SQLite; Refresh fails without losing the view | `training-loader.test.ts`, `training-projections.test.ts` |
| Certificate expires while offline | the local copy uses `valid_until` / `next_change_at`, the card turns expired | `training-domain.test.ts`; PEO-03 X1–X3 |
| Session replaced during a refresh | late response rejected (`RemoteSessionEnded`, `remote.ts:29-35`) | `training-remote.test.ts` |
| Scope revoked | downloaded training data removed, drafts and outbox kept | `training-projections.test.ts` |
| Newer row unreadable | consumer unavailable until a full bootstrap; never read as "no policy" | `training-projections.test.ts` |

## Tests that prove it

| Layer | File | Command | Result 2026-12-08 |
|---|---|---|---|
| Mobile | `training-domain.test.ts` (2), `training-loader.test.ts` (1), `training-projections.test.ts` (5), `training-remote.test.ts` (1), `training-ui.test.ts` (1) | node test runner (brief command) | 10/10 pass |
| Backend | `tests/test_people_b_03.py` (18), `tests/test_eligibility_receipt_capture_360.py` (2) | pytest in `wbflows-api-1`, DB `wbf_b`, `--reuse-db` | 20/20 pass |
| Web | W50/W51 tests: see PEO-03 / PEO-04 | — | — |

## Gaps found in this flow
- **FLD-19-G1:** a default courier cannot read their own certificates or evaluations. P30 sends the reads only when `me.permissions` contains `training.read` / `evaluation.read` (`mobile/src/features/training/projection-state.ts:244-245`), the courier profile has neither (`backend/organizations/defaults.py:172-185`), and the server has no "own records" rule: both reads answer 403 (T8). Granting `training.read` or `evaluation.read` to couriers is not a fix: those codes read every person in scope (T9 for the supervisor). Blocks integral test: yes (the P30 step of #431 cannot pass with default roles). Production: yes (the screen designed for the courier's feedback is empty). Destination: new issue (self-scoped read of one's own certificates and evaluation feedback, e.g. allow `subject = caller` without the office permission, plus a P30 test against the real permission set).
- **FLD-19-G2:** the certificate card says only "Certificate" and dates (`mobile/src/features/training/CertificationCard.tsx:33-45`); the API row carries `training_version_id` but no course code or name (T10), so a courier with two courses cannot tell them apart. Blocks integral test: no. Production: no. Destination: backlog (add course code/name to the certificate read, show it on P30).
- **FLD-19-G3:** qualification cards show the action and its status but not the center or quadrant (`QualificationCard.tsx:31-43`). Courier-4 gets six "release" cards, three qualified and three not, with no way to tell which quadrant each covers (T6). Blocks integral test: no. Production: yes for releases (the courier cannot know where they may release). Destination: backlog.
- **Phone (NO VERIFICADO, #431):** P30 from Help on the S24, Refresh with and without signal, light/dark and 130 % text, TalkBack reading of the status cards.

## Data left on `wbflows`
- `demo-courier-4`: certificate `5cdc04c3…` (TR-MER-RELEASE v1, quadrant `12173d84…`, valid until 2027-01-07), its verified evidence upload, and evaluation `560ac7ed…` (EV-MER-RELEASE v1, pass, 90), all created by `demo-admin`.

## Questions for the owner
- Should a courier see their own evaluation scores and observations on the phone, or only the outcome (pass / low)? Today the design shows feedback without raw scores, and with default roles shows nothing.
- Should P30 name the quadrant or center of each qualification, given couriers move between quadrants?
