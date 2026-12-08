# New issue draft (not published)

**Title:** [Backend/Mobile] Courier reads own certificates and evaluation feedback on P30

**Why a new issue:** no open issue covers self-scoped reads of people records. #431 only verifies, and granting the office codes is not a fix (they read every person in scope). Flow: [FLD-19](../fld-19-phone-training.md), gap FLD-19-G1.

## 1. Context
- P30 ("Capacitación", from the Help tab) is built to show the courier's qualifications, certificates and evaluation feedback offline.
- Qualifications arrive through the bootstrap `eligibility` and work.
- Certificates and evaluations are downloaded on "Refresh" with `GET /users/{self}/trainings/` and `GET /evaluations/?subject=self`, but only when `me.permissions` holds `training.read` / `evaluation.read` (`mobile/src/features/training/projection-state.ts:244-245`, `remote.ts:77-78`).
- The default courier profile has neither code (`backend/organizations/defaults.py:172-185`), and the server has no "own records" rule: both reads answer 403 (replay T0, T8). P30 can only show "Certificates require authorization" and "Private evaluations require authorization".
- Giving couriers `training.read` or `evaluation.read` would let them read every person in their scope (replay T9 for the supervisor), so it is not a fix.

## 2. Objective
A courier reads their own certificates and the feedback of their own evaluations, and nobody else's, with the default profile.

## 3. Scope and out of scope
In scope:
- Server rule: the caller may read certificates and evaluations where `subject = caller`, without the office read code.
- The phone requests them on Refresh regardless of `me.permissions`, and caches them as it does today.
- Tests for the rule and for P30 against the real default permission set.

Out of scope:
- Showing raw scores (P30 shows outcome and observations; owner question in FLD-19).
- Course name on the certificate card (FLD-19-G2) and quadrant on qualification cards (FLD-19-G3): backlog, unless done in the same PR at no extra cost.
- Evaluation notices (part of the notice-delivery fix in #431).

## 4. Data model
No change.

## 5. Contract (API/interfaces)
**[ASSUMPTION]** two options; the planner picks one:
- (a) the existing routes allow `subject = caller`: `GET /users/{self}/trainings/` and `GET /evaluations/?subject=self` return 200 for the caller's own subject without `training.read` / `evaluation.read`, and stay 403 (or 404) for anyone else;
- (b) new read-only routes such as `GET /me/trainings/` and `GET /me/evaluations/`.

Either way: same serializers minus office-only fields, `code` + `params` errors, OpenAPI and `packages/api-client` regenerated in the same PR.

## 6. Behaviour
- A courier with no certificates sees the empty state, not a denial notice.
- Voided and corrected evaluations show as the API marks them; nothing is deleted.
- Offline, P30 shows the last downloaded copy with its date.

## 7. Edge cases and errors
- Another subject's id in the URL or filter: 403 or 404, never data.
- Deactivated user or revoked session: the usual 401/403 handling.
- Certificate revoked after download: the next refresh shows it revoked.

## 8. Acceptance criteria
- [ ] Backend test: a default courier reads own certificates and evaluations; reading another person's is refused.
- [ ] Mobile test: P30 Refresh with the default courier permission set downloads and shows both lists.
- [ ] FLD-19 replay T8 returns 200 with the courier's own rows; the flow moves from PARCIAL to COMPLETO-RECORRIDO for the server path.
- [ ] Device check on the S24 stays in #431.

## Notes
- Source gap: FLD-19-G1 (blocks the P30 step of #431 and production).
- Related owner question in FLD-19: does the courier see scores or only the result?
