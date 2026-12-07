# Flow ACC-01: web sign-in, organization choice, forced password change (W1)

- **Roles:** every office profile (supervisor, coordinator, entomologist, warehouse, promoter, regulatory, admin); platform admin has its own home.
- **Goal:** an office user signs in on W1, lands in the right organization and, when an administrator issued a temporary password, must replace it before anything else works. Sign-out ends the session.
- **Priority:** P1.
- **Status:** COMPLETO-RECORRIDO for the server path and the web calls (sign-in, CSRF, lockout, forced change, sign-out), with Vitest for W1 and the chooser. The organization chooser is COMPLETO-AUTO only (the demo has one organization). The change-password screen and its guard have no Vitest test (G1).

## Diagram

```mermaid
sequenceDiagram
  actor U as Office user (W1 /login)
  participant W as Web (TanStack Router guards)
  participant API as /api/v1
  U->>W: username + password
  W->>API: GET /auth/csrf/ (cookie), POST /auth/login/ (no device_id, X-CSRFToken)
  alt wrong credentials / locked
    API-->>W: 401 invalid_credentials / 429 throttled + Retry-After
  else ok
    API-->>W: 200 {me, server_time} + session cookie
    alt me.must_change_password
      W->>U: /change-password (every other API call is 403 password_change_required)
      U->>API: POST /auth/password-change/ {current_password, new_password}
      API-->>W: 204, then GET /me/
    else me.organization == null (several memberships)
      W->>U: /select-organization
      U->>API: GET /me/ with X-Organization: <slug>
    else platform only
      W->>U: platform home
    end
    W->>U: redirect target (validated) or area home
  end
  U->>API: POST /auth/logout/ -> 204
```

## Steps

| # | Screen | Action | Endpoint | Effect | Next | Status · evidence |
|---|---|---|---|---|---|---|
| 1 | W1 `/login` | page loads | `GET /auth/csrf/` (`api/csrf.ts`, `use-csrf-bootstrap.ts`) | CSRF cookie | 2 | COMPLETO-RECORRIDO (R1, R2) |
| 2 | W1 | submit username + password | `POST /auth/login/` without `device_id` (`auth/request-login.ts:32-38`); one retry on a CSRF 403 and one on a stale stored slug (`:91-99`) | 200 `{me, server_time}`, `sessionid` cookie | 3 | COMPLETO-RECORRIDO (R2) + Vitest `LoginPage.test.tsx` 37/37 |
| 3 | W1 | wrong password, unknown user | same | 401 `invalid_credentials`; after 5 failures per username+address: 429 `throttled` with `Retry-After` | stay | COMPLETO-RECORRIDO (R4) |
| 4 | `/change-password` | forced change after a temporary password (`use-login.ts:25-29`, guard `router/guards.ts:69-75`) | `POST /auth/password-change/` then `GET /me/` (`ChangePasswordPage.tsx:45-50`) | `must_change_password` false, session kept | 6 | COMPLETO-RECORRIDO (R5, R6); no Vitest (G1) |
| 5 | `/select-organization` | several memberships, `me.organization == null` | `GET /me/` with `X-Organization` (`session/organization-switch.ts`, `use-select-organization.ts`) | active organization pinned in the session | 6 | COMPLETO-AUTO (Vitest `SelectOrganizationPage.test.tsx` 10/10, `organization-switch.test.ts` 5/5, backend `test_active_organization.py`); not replayable live (G2) |
| 6 | area home | lands on the validated `redirect` or home | `GET /me/` | permissions drive menus | — | COMPLETO-RECORRIDO (R2) |
| 7 | shell | sign out | `POST /auth/logout/` | session ended; idempotent | W1 | COMPLETO-RECORRIDO (R7) |

## Replay evidence (isolated stack `wbflows`, 2026-12-07)

Script outside git: `scratchpad/replay/a2/acc_peo.py` (runs 2 and 3; run 3 with `RESUME_USER`), executed in `wbflows-api-1`. No password or token was printed.

- **R1:** `POST /auth/login/` without the CSRF cookie → 403 `permission_denied` (the web client then fetches the cookie and retries once).
- **R2:** `demo-admin` → 200, body keys `me, server_time`, `sessionid` cookie set; `me.organization = demo`, `organizations = [demo]`, `must_change_password false`, 140 permissions, `auth_policy.web_session_seconds 43200` (12 h), `is_platform_admin false`. `GET /me/` → 200 same user.
- **R3:** `GET /me/` with `X-Organization: no-such-org` → 403 `no_active_membership` (what the stale-slug retry handles).
- **R4:** `wbf-nobody` (no such user) attempts 1–5 → 401 `invalid_credentials`; attempt 6 → 429 `throttled`. A rerun 1 min later → 429 at once (the lock lasts `AUTH_LOGIN_LOCKOUT_MINUTES` = 15). No demo user was locked.
- **R5:** admin issued a temporary password to the test user `wbf-a2-410fab` (PEO-01). Web login with it → 200 `must_change_password true`; `GET /incidents/mine/` → 403 `password_change_required`; `GET /me/` → 200 (opt-in view).
- **R6:** `POST /auth/password-change/` wrong current → 401 `invalid_credentials`; same password → 400 `new_password: password_unchanged`; valid → 204; `GET /me/` → `must_change_password false`, profiles `[courier]`.
- **R7:** `POST /auth/logout/` → 204; `GET /me/` → 401 `not_authenticated`; logout again → 204.
- Demo data: one organization and no user with two active memberships, so the chooser cannot be walked here.

## Lists, states and validations
- Failure messages never say which part was wrong (`auth/login-failure.ts:252-265`): `credentials`, `locked` (minutes from `Retry-After`), `noMembership`, `network`, `server`, `generic`.
- Lockout is per username **and** address (`backend/accounts/login_attempts.py`), so nobody can lock another user out from elsewhere; per-address throttle 30/min, per user+address 10/min (`config/settings/base.py:185-186`).
- An expired temporary password (72 h, `PLATFORM_TEMPORARY_PASSWORD_HOURS`) is refused as `invalid_credentials` (`backend/accounts/services.py:111-115`).
- The `redirect` target is validated (`router/safe-redirect.ts`, Vitest 21/21); external targets are ignored.
- Password change keeps the web session (new auth hash) and ends the user's phone sessions (`backend/accounts/views.py:441-472`).

## Mid-flow failures

| Failure | Behaviour | Evidence |
|---|---|---|
| No network | `network` failure message, nothing stored | `LoginPage.test.tsx` |
| CSRF cookie missing or stale | one transparent retry with a fresh cookie | `request-login.ts:89-94`; R1 |
| Stored slug of another user | slug forgotten, one retry | `request-login.ts:95-99`; R3 |
| Session expires while working | session-expired dialog, re-auth without replaying writes | `session-expiry.test.tsx` 25/25 |
| Pending password change | API refuses everything but `/me/`, logout, password change, privacy notice | R5; `backend/accounts/password_change.py` |
| Membership removed | 403 `no_active_membership` → W1 notice `no-membership` | `guards.ts:62-66`; `PEO-02` R8 |

## Tests that prove it

| Layer | File | Command | Result 2026-12-07 |
|---|---|---|---|
| Web | `src/auth/LoginPage.test.tsx`, `SelectOrganizationPage.test.tsx`, `src/session/organization-switch.test.ts`, `session-expiry.test.tsx`, `src/router/*.test.ts(x)` (guards, safe-redirect, router, area-access) | `cd web && npx vitest run <paths>` | 37/37, 10/10, 5/5, 25/25, 92/92 pass |
| Backend | `test_login.py`, `test_auth_hardening.py`, `test_auth_policy_125.py`, `test_active_organization.py`, `test_session_identity.py`, `test_personnel_temporary_password.py`, `test_refresh_logout.py` | pytest in `wbflows-api-1`, DB `wbf_a`, `--reuse-db` | all pass (part of a 337/337 run of 21 auth/people files, 3 min 33 s) |
| E2E | `web/e2e/auth.spec.ts`, `auth-a11y.spec.ts` exist; not run here | — | — |

## Gaps found in this flow
- **ACC-01-G1:** the forced change has no web test. No Vitest covers `ChangePasswordPage.tsx` (failure mapping `:17-23`) or the `must_change_password` redirect in `router/guards.ts:69-75`/`:79-82`. The server path works (R5, R6). Blocks integral test: no. Production: no. Destination: #431 (checklist: forced password change journey).
- **ACC-01-G2:** the organization chooser cannot be replayed on the demo seed (one organization, no multi-membership user). Not a defect; covered by Vitest and `test_active_organization.py`. The #431 script needs a second organization and a shared user. Destination: #431.
- **Note:** a temporary password is shown once to the admin and must be delivered by hand; there is no e-mail or SMS delivery (by design, `backend/accounts/README.md` "not an invitation").

## Questions for the owner
- Is 12 h the right web session length for office users (`AUTH_WEB_SESSION_AGE_SECONDS`)?
- Are 5 failed attempts / 15 min lockout per user and address acceptable for the office?
