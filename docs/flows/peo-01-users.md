# Flow PEO-01: users and memberships (W48)

- **Roles:** admin (web W48 `/settings/users`, W49 actions, W65 memberships view).
- **Goal:** the admin lists the organization's people, creates a login with its private personnel file, assigns profile and scope, hands over a one-time temporary password, and later deactivates (with reason) or reactivates the person. No delete exists.
- **Priority:** P1.
- **Status:** COMPLETO-RECORRIDO for every call W48/W49 make (list, create, assign, temporary password, deactivate, reactivate) with Vitest 10/10. W48 lacks columns the screen spec asks for and there is no web edit of person data (G1, G2).

## Diagram

```mermaid
sequenceDiagram
  actor A as Admin (W48 / W49)
  participant API as /api/v1
  actor P as New person
  A->>API: GET /users/?page&page_size=25&search&is_active&ordering
  A->>API: GET /memberships/ (pages of 200), GET /roles/ (profile names)
  A->>API: POST /users/ {username, display_name, center_id, work_email?}
  API-->>A: Personnel (membership with no profile, scope none)
  A->>API: GET /memberships/{id}/ then POST /memberships/{id}/change-scope/ {profiles, scope, expected_revision}
  A->>API: POST /users/{id}/temporary-password/ (shown once, 72 h)
  A-->>P: temporary password by hand
  P->>API: web sign-in, forced change (ACC-01)
  A->>API: POST /users/{id}/deactivate/ {expected_revision, reason}
  A->>API: POST /memberships/{id}/change-scope/ {is_active: true} (reactivate)
```

## Steps

| # | Screen | Action | Endpoint | Effect | Next | Status · evidence |
|---|---|---|---|---|---|---|
| 1 | W48 `/settings/users` | list, search, "Active/Inactive" segmented filter (visible default), sort by name | `GET /users/?page&page_size=25&search&is_active&ordering` (`people-admin/users-query.ts:14-36`, `users-table.ts`) | server-paged rows: name, RFC masked, status, profiles | 2 / W49 | COMPLETO-RECORRIDO (R1) |
| 2 | W48 | profile names per row | `GET /memberships/?page&page_size=200` (≤20 pages) and `GET /roles/?page=1&page_size=200` (`users-query.ts:47-78`) | labels instead of ids | — | COMPLETO-RECORRIDO (W65 R6, PEO-05 R1) |
| 3 | W48 "New user" dialog | username, display name, center, e-mail, profile, center scope | `POST /users/` (`people-requests.ts:13-15`) | login with unusable password + Personnel + membership (no profile, scope none) | 4 | COMPLETO-RECORRIDO (R2, R3) |
| 4 | same dialog | assign profile and scope (second write; retry repeats only this) | `GET /memberships/{id}/` + `POST /memberships/{id}/change-scope/` (`people-requests.ts:29-43`, `use-new-user.ts:29-43`) | profile and scope set | 5 | COMPLETO-RECORRIDO (R4) |
| 5 | W49 "Temporary password" | issue and show once | `POST /users/{id}/temporary-password/` (`people-requests.ts:62-66`) | `must_change_password`, expires in 72 h, phone sessions ended | ACC-01 | COMPLETO-RECORRIDO (R5) |
| 6 | W49 "Deactivate" | reason (min 10 chars) + revision | `POST /users/{id}/deactivate/` (`people-requests.ts:68-80`) | membership inactive, sessions revoked, reason shown on W49 | 7 | COMPLETO-RECORRIDO (R6) |
| 7 | W49 "Reactivate" | keep profiles and scope | `POST /memberships/{id}/change-scope/ {is_active: true}` (`people-requests.ts:46-60`) | membership active again | — | COMPLETO-RECORRIDO (R7) |

## Replay evidence (isolated stack `wbflows`, 2026-12-07)

Scripts `scratchpad/replay/a2/acc_peo.py` (runs 1–3) and `reactivate.py`. Test logins created: `wbf-a2-a27ef0` (run 1 stopped by a script error after its temporary password; deactivated by `cleanup.py`) and `wbf-a2-410fab` (used for ACC-01/ACC-05/PEO-02, deactivated at the end). Neither password was printed. Center `C-DEMO-01`, profile `courier`.

- **R1:** `GET /users/?page=1&page_size=25&ordering=display_name&is_active=true` → 200, count 16 before the test users; row keys `center_id, deactivation_reason, display_name, has_rfc, id, is_active, membership_id, personnel_id, quadrant_id, revision, work_email, work_phone`. `search=courier` → 6; `is_active=false` → 0.
- **R2:** `POST /users/ {username wbf-a2-410fab, display_name, center_id, work_email}` → 201, `is_active true`, `has_rfc false`, `revision 1`.
- **R3:** same username again → 400 `username: unavailable`; neither `username` nor `membership_id` → 400 `membership_id: invalid`.
- **R4:** new membership → `profiles []`, scope `none/none`, revision 1. `change-scope {profiles:[courier], scope: centers selected [C-DEMO-01], quadrants all}` → 200; the same body with the old revision → 409 `stale_revision`.
- **R5:** `POST /users/{id}/temporary-password/` → 200 with a password and `expires_at` +72 h; for the admin's own account → 400 `user: own_account`. The forced change is ACC-01 R5–R6.
- **R6:** deactivate with reason `"x"` → 400 `reason: void_reason_too_short {min_length: 10}`; with a real reason → 200 `is_active false`, `deactivation_reason` stored; web login afterwards → 403 `no_active_membership`.
- **R7:** `change-scope {is_active: true}` with current profiles/scope → 200 active; `GET /users/{id}/` → active, `deactivation_reason` cleared. Deactivated again afterwards (200).
- **Permissions:** `demo-supervisor` → `GET /users/` 403 `permission_denied`, `GET /users/operational/` 200 (count 16): supervisors only see the limited operational projection.

## Lists, states and validations
- Server paging, `search` over work fields, `is_active` filter, `display_name`/`created_at` ordering with stable id tie (`backend/accounts/README.md`).
- No delete; deactivation needs a reason of at least `void_reason_min_length` (10) and the current revision. The last administrator cannot be removed (`test_profile_admin_guards.py`).
- A temporary password is refused for shared accounts (other organization or platform admin) and inactive people (`backend/accounts/personnel_services.py:318-357`).
- Every write leaves an `AccessLog` receipt (`user.create`, `user.update`, `user.temporary_password`, …), see PEO-02 R6.

## Mid-flow failures

| Failure | Behaviour | Evidence |
|---|---|---|
| Assignment fails after the login was created | person kept; retry repeats only the assignment | `people-admin.test.tsx` "a failed assignment keeps the created user…" |
| Concurrent edit | 409 `stale_revision`; the web re-reads the membership before each write | R4; `people-requests.ts:28-30` |
| Contention with a login or another admin | 429 `administration_in_progress`, retryable | `backend/accounts/README.md`; `test_people_deactivation_race.py` (not run here) |
| Session expired during a write | one guarded write, no replay after re-auth | `use-admin-write.ts`; `w-03.test.tsx` 401 journey |

## Tests that prove it

| Layer | File | Command | Result 2026-12-07 |
|---|---|---|---|
| Web | `src/people-admin/people-admin.test.tsx` (create + temporary password shown once, failed assignment retry, hidden without permissions, change scope, deactivate with reason, inactive record, reactivate) | `cd web && npx vitest run src/people-admin` | 10/10 pass |
| Backend | `test_accounts_b_02.py` (16), `test_personnel_temporary_password.py` (6), `test_personnel_guards.py` (4), `test_personnel_scope.py` (3), `test_personnel_deactivation_reason.py` (3), `test_personnel_throttles.py` (2), `test_account_authority.py` (5), `test_membership_list_filter.py` (1), `test_profile_admin_guards.py` (7) | pytest in `wbflows-api-1`, DB `wbf_a`, `--reuse-db` | all pass (part of a 337/337 run) |

## Gaps found in this flow
- **PEO-01-G1:** W48 lacks the columns its spec lists. `docs/web-screens.md` W48 asks for center, expired trainings and app version; the table shows name, RFC (masked), status and profiles only (`web/src/people-admin/use-user-columns.tsx:13-46`). Blocks: no. Destination: backlog.
- **PEO-01-G2:** person data cannot be edited or completed on the web. `PATCH /users/{id}/` (display name, center, quadrant, work contact, RFC) has no web caller, and the create dialog sends no phone, quadrant or RFC (`web/src/people-admin/people-requests.ts:6-15`). The API works (PEO-02 R2). Blocks integral test: no. Production: yes for RFC capture (PEO-02-G1). Destination: backlog (RFC part in #120).
- **Note:** test logins `wbf-a2-a27ef0`, `wbf-a2-410fab` and profile `wbf-a2-copia-a27ef0` remain in the `wbflows` database, deactivated or unassigned (no delete exists).

## Questions for the owner
- Who creates courier accounts in production: the client's admin on W48, or IT during phone provisioning (#146)?
- Should W48 show expired trainings and the phone's app version (spec) now, or after the integral test?
