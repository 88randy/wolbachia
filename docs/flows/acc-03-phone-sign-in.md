# Flow ACC-03: phone sign-in and unlock (P1, P2)

- **Roles:** courier (mobile P1 login, P2 unlock).
- **Goal:** the courier signs in once online with username and password; the phone stores a device-bound token pair, creates a 4-digit PIN and from then on unlocks offline (PIN, biometrics or password). Tokens refresh in the background; a revoked or reused session ends the phone session.
- **Priority:** P1.
- **Status:** COMPLETO-RECORRIDO for the server path (login, refresh, reuse detection, logout, device row). P1/P2 logic is COMPLETO-AUTO (node tests, 71/71). On-device rendering, SQLCipher, Keystore and biometrics are NOT VERIFIED (#431, #211).

## Diagram

```mermaid
sequenceDiagram
  actor C as Courier (P1 / P2)
  participant M as Phone (AuthController + CredentialStore)
  participant API as /api/v1
  C->>M: P1 username + password (online only)
  M->>M: refuse a different username while local records of the previous owner exist
  M->>API: POST /auth/login/ {username, password, device_id, app_version}
  API-->>M: 200 {access, refresh, me, server_time} (Device + DeviceSession)
  M->>M: store pair + password verifier (PBKDF2), clock-skew warning
  M->>API: GET /field/rules/ (pin_max_attempts, session_idle_minutes, clock_skew_review_seconds)
  C->>M: create PIN (4 digits, no repeats or sequences)
  Note over M: cold start / background / idle -> locked (P2)
  C->>M: P2 PIN or biometrics; after pin_max_attempts the full password
  M->>API: POST /auth/refresh/ {refresh, device_id} (single-flight, online only)
  alt revoked / reused / device revoked
    API-->>M: 401 session_revoked / invalid_token, 403 device_revoked
    M->>M: session ended: P1, keep outbox and drafts, final upload if allowed (ACC-05)
  end
```

## Steps

| # | Screen | Action | Endpoint | Effect | Next | Status · evidence |
|---|---|---|---|---|---|---|
| 1 | P1 `LoginScreen` | type username + password; offline → "no signal"; other owner's local records → refused before any call | none | `auth-controller.ts:159-171` | 2 | COMPLETO-AUTO (`auth-controller.test.ts`, `auth-policy.test.ts`) |
| 2 | P1 | sign in | `POST /auth/login/` with `device_id`, `app_version` (`auth/create-auth.ts:75-78`, `auth-api.ts:15-32`) | Device + DeviceSession, token pair, `me` | 3 | COMPLETO-RECORRIDO (R1, R2) |
| 3 | (background) | read auth rules | `GET /field/rules/` | PIN limit, idle minutes, clock-skew threshold | 4 | COMPLETO-RECORRIDO (R3) |
| 4 | P2 (create PIN) | create and confirm PIN | none (local) | PIN verifier in SecureStore | home | COMPLETO-AUTO (`local-unlock.test.ts`, `auth-controller.test.ts`) |
| 5 | P2 (unlock) | PIN / biometrics / password after lock | none (local) | unlock grant; limit → password; 5 bad passwords clear credentials, keep work | home | COMPLETO-AUTO (`local-unlock.test.ts`, `idle-lock.test.ts`, `auth-transitions.test.ts`); device NOT VERIFIED |
| 6 | (background) | rotate the token pair | `POST /auth/refresh/` (`auth-api.ts:34-48`, `session-requests.ts`) | new pair; old refresh retired | — | COMPLETO-RECORRIDO (R4) + `session-requests.test.ts` |
| 7 | (any) | session ends remotely | refresh/sync answers `session_revoked`, `invalid_token`, `device_revoked` | P1 shown, unlock disabled, final upload (ACC-05) | P1 | COMPLETO-RECORRIDO (R5) + `session-end.test.ts` 12/12 |
| 8 | Settings / sign-out | end the session | `POST /auth/logout/` (bearer) | session revoked (`logout`) | P1 | server COMPLETO-RECORRIDO (R6); phone sign-out in progress (ACC-04, branch `develop-mobile-logout`) |

## Replay evidence (isolated stack `wbflows`, 2026-12-07)

Script `scratchpad/replay/a2/acc_peo.py` (run 3). Phone logins replayed with a fresh `device_id`, `app_version wbf-a2-0.0.1` and a `wbf-a2-*` label.

- **R1:** phone login of a non-existent user → 401 `invalid_credentials`.
- **R2:** `demo-courier-3` → 200, keys `access, me, refresh, server_time`; `me.organization demo`, profiles `[courier]`.
- **R3:** `GET /field/rules/` → `clock_skew_review_seconds 300`, `pin_max_attempts 3`, `session_idle_minutes 5`.
- **R4:** refresh with another `device_id` → 401 `invalid_token`; refresh with the right one → 200 `access, refresh, server_time`; `GET /me/` with the new access → 200.
- **R5:** reuse of the already-rotated refresh → 401 `session_revoked`; `GET /me/` with the current access → 401 `session_revoked` (the whole session is burned).
- **R6:** bearer `POST /auth/logout/` → 204 (accepted even on a revoked session).
- **R7:** Device row: `label wbf-a2-c3-…`, `app_version wbf-a2-0.0.1`, not revoked, session `revoke_reason refresh_reuse`.
- Deactivated user (PEO-02 R8): login → 403 `no_active_membership`. Revoked device (ACC-05 R7): login → 403 `device_revoked`.

## Lists, states and validations
- P1 states (`login-error.ts`, `auth-policy.test.ts`): wrong credentials, device revoked, throttled with minutes from `Retry-After`, no signal, generic, different user, cleanup failed.
- Rules come from the server and are clamped on the phone (`auth-rules.ts`; PIN 1..10, idle 1..30 min, skew 30..3600 s).
- Clock skew beyond the threshold warns but does not block login.
- Server lockout and throttles are the same as ACC-01 (per username+address).

## Mid-flow failures

| Failure | Behaviour | Evidence |
|---|---|---|
| No network at first login | "no signal", no call | `auth-controller.test.ts` "enforces offline first-login…" |
| No network later | unlock offline; refresh waits; never strands the pair | `session-requests.test.ts` "does not refresh offline…" |
| Refresh reuse / bearer revoked | session ends, outbox and drafts kept | R5; `auth-api.test.ts` "classifies refresh expiry…" |
| Failed credential write | previous credentials kept, stays on P1 / PIN setup | `auth-controller.test.ts` "a refused login credential write…" |
| App killed during a password attempt | attempt counted, online login required | `local-unlock.test.ts` "a killed final password attempt…" |
| Background / idle | locks at once / warns at T-1 and locks at T | `idle-lock.test.ts` |
| Temporary password (`must_change_password`) | login succeeds, then every call is 403 | G1 (code read) |

## Tests that prove it

| Layer | File | Command | Result 2026-12-07 |
|---|---|---|---|
| Mobile | `auth-api`, `auth-controller`, `auth-origin`, `auth-policy`, `auth-sync`, `auth-transitions`, `idle-lock`, `local-unlock`, `session-end`, `session-requests`, `session-data-recovery`, `observe-sync-session`, `location-after-unlock`, `server-settings` (`.test.ts`) | `cd mobile && node --experimental-strip-types --test test/<file>` | 71/71 pass |
| Backend | `test_login.py` (34), `test_bearer_authentication.py` (23), `test_refresh_logout.py` (24), `test_device_models.py` (12), `test_auth_policy_125.py` (20) | pytest in `wbflows-api-1`, DB `wbf_a`, `--reuse-db` | all pass (part of a 337/337 run) |

## Gaps found in this flow
- **ACC-03-G1:** a courier with a temporary password can sign in on the phone, but nothing works afterwards. `_mobile_login` does not check `must_change_password` (`backend/accounts/views.py:170-189`), the phone ignores `me.must_change_password` and has no change screen, and every later call answers 403 `password_change_required` (`backend/accounts/authentication.py:93`, proven on the web in ACC-01 R5). The sync plan treats it as `forbidden` and stops (`mobile/src/sync/sync-failure.ts:92-94`). Blocks integral test: no (change it on the web first). Production: no, with that procedure. Destination: #146 (checklist: provisioning step "replace the temporary password on the web before the first phone sign-in", or handle it on P1).
- **ACC-03-G2:** a deactivated courier gets the generic error on P1. `no_active_membership` is not mapped (`mobile/src/auth/login-error.ts:9-16`). Blocks: no. Destination: backlog.
- **ACC-03-G3:** the phone sends no `label` or serial at login (`mobile/src/auth/create-auth.ts:77`), so W67 shows a blank phone name for real phones (FLD-24 R1). Blocks: no. Destination: #146.
- **Phone (NO VERIFICADO, #431):** P1/P2 rendering, SQLCipher open, Keystore-backed SecureStore, biometrics Class 3, PBKDF2 timing on the S24 (#211).

## Questions for the owner
- Should couriers ever get a temporary password, or does IT always set the final one during provisioning?
- "Forgot your password?" on P1 says "call your supervisor", but only the admin can issue a temporary password (`user.update`). Should supervisors get that action?
