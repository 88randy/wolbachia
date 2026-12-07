# Flow ACC-05: lost phone, remote sign-out from W49, final upload

- **Roles:** admin (web W49 person record; W67 phones list), courier (mobile).
- **Goal:** when a phone is lost, the admin signs the person out of their phones. The phone can no longer use the API, but it keeps one final upload so unsent field work still reaches the server. A device-level block (the phone can never sign in again) exists in the API.
- **Priority:** P1.
- **Status:** COMPLETO-RECORRIDO for the server path of both variants (W49 session revoke and device revoke) and for the W49 call. The device revoke has no web screen (G1). Phone behaviour after revoke is COMPLETO-AUTO (`session-end.test.ts`); on-device NOT VERIFIED.

## Diagram

```mermaid
sequenceDiagram
  actor A as Admin (W49 / W67)
  participant API as /api/v1
  participant M as Lost phone
  A->>API: W49 "Sign out on their phone": POST /users/{id}/revoke-device-sessions/ {allow_final_upload: true}
  API-->>A: {revoked_sessions: n} (reason admin_revoke, deadline +72 h)
  opt API only (no screen)
    A->>API: POST /devices/{id}/revoke/ {allow_final_upload} -> Device.is_revoked
  end
  M->>API: GET /me/, POST /auth/refresh/
  API-->>M: 401 session_revoked
  M->>API: POST /field/sync/ (final upload, any events, even with expired access)
  API-->>M: 200 + X-Session-Revoked: true (upload spent)
  M->>API: POST /field/sync/ again
  API-->>M: 401 session_revoked -> P1, local unlock disabled, outbox kept
  M->>API: POST /auth/login/ same device_id
  API-->>M: 200 after W49 revoke / 403 device_revoked after device revoke
```

## Steps

| # | Screen | Action | Endpoint | Effect | Next | Status · evidence |
|---|---|---|---|---|---|---|
| 1 | W67 `/settings/phones` | find the phone (search label/serial/version/username, filter revoked, sort) | `GET /devices/?page&page_size&search&is_revoked&ordering&user` (`devices/phones-query.ts:12-35`) | list with version and last seen | W49 | COMPLETO-RECORRIDO (R2) + Vitest `PhonesPage.test.tsx` 23/23 |
| 2 | W49 `/settings/users/<id>` | "Sign out on their phone" → confirm (`RevokeSessionsButton.tsx:16-27`, shown with `user.revoke_device_sessions` and active person) | `POST /users/{id}/revoke-device-sessions/ {allow_final_upload: true}` | every session of the person in this org revoked, `admin_revoke`, final-upload deadline | 4 | COMPLETO-RECORRIDO (R10); no Vitest for the button (G2) |
| 3 | (no screen) | block the device itself | `POST /devices/{id}/revoke/ {allow_final_upload}` | `Device.is_revoked`, all its sessions `device_revoked` | 4 | COMPLETO-RECORRIDO (R3, R8) via API only; FALTANTE in the web (G1) |
| 4 | phone (background) | next call | any bearer call / refresh | 401 `session_revoked` | 5 | COMPLETO-RECORRIDO (R4, R11) |
| 5 | phone (background) | final upload | `POST /field/sync/` with the old access | 200 + `X-Session-Revoked: true`, upload spent | 6 | COMPLETO-RECORRIDO (R5, R11) + `session-end.test.ts` 12/12 |
| 6 | phone | further sync | `POST /field/sync/` | 401 → credentials erased, outbox and drafts kept, P1 | P1 | COMPLETO-RECORRIDO (R6, R11) |
| 7 | P1 | sign in again on the same phone | `POST /auth/login/` | after W49: 200; after device revoke: 403 `device_revoked` ("This phone was deactivated") | — | COMPLETO-RECORRIDO (R7, R12) |

## Replay evidence (isolated stack `wbflows`, 2026-12-07)

Script `scratchpad/replay/a2/acc_peo.py` (run 3). Only sessions and devices created by the script were revoked: the device path used a fresh `demo-courier-2` login on a new device; the W49 path used the test user `wbf-a2-410fab`, which had no other session.

- **R1:** `demo-courier-2` phone login on a new device labelled `wbf-a2-lost-8874cd` → 200; bootstrap 200.
- **R2:** admin `GET /devices/?search=wbf-a2-lost-8874cd` → 1 row (`app_version wbf-a2-0.0.1`, not revoked, `last_seen_at` set). `GET /devices/?user=<courier-2>&is_revoked=false` → 11 (other agents' phones, untouched).
- **R3:** `POST /devices/{id}/revoke/ {allow_final_upload: true}` → 200 `is_revoked true`.
- **R4:** phone `GET /me/` → 401 `session_revoked`; refresh → 401 `session_revoked`.
- **R5:** `POST /field/sync/` (empty batch) with the old access → 200, header `X-Session-Revoked: true`, keys `changes, results, server_time`.
- **R6:** second sync → 401 `session_revoked` (the final upload is single-use).
- **R7:** login again with the same `device_id` → 403 `device_revoked`.
- **R8:** revoke again with `allow_final_upload: false` → 200 (idempotent); `GET /devices/{id}/` → `is_revoked true`, `revoked_at` set.
- **R9:** `wbf-a2-410fab` (courier profile) phone login → 200; bootstrap 200.
- **R10:** W49 call `POST /users/{id}/revoke-device-sessions/ {allow_final_upload: true}` (the button's exact body) → 200 `{revoked_sessions: 1}`.
- **R11:** phone `GET /me/` → 401 `session_revoked`; final sync → 200; second sync → 401 `session_revoked`.
- **R12:** login again on the same phone → 200: a session revoke does not block the device.

## Lists, states and validations
- W67 list: server paging, search (label, serial, app version, username of a same-org member), `is_revoked` filter, ordering by label/serial/app_version/last_seen_at/created_at, stable id tie (`backend/accounts/README.md` "Device table queries"). Read only: no revoke, upload or version controls (`PhonesPage.test.tsx` "is read only…").
- Final upload: only for `admin_revoke` and `device_revoked`, only when asked, within `AUTH_REVOKED_FINAL_UPLOAD_HOURS` (72 h), once, only on opt-in views (`/field/sync/`, `field_sync/views.py`) (`backend/accounts/revocation.py:25,41-45,124-136`).
- A password change or reset cancels pending final uploads; deactivation revokes sessions as `membership_inactive`, with no final upload (`backend/accounts/personnel_services.py:375`).

## Mid-flow failures

| Failure | Behaviour | Evidence |
|---|---|---|
| Phone offline when revoked | keeps working locally; on reconnect gets 401, then final upload | `session-end.test.ts` "refresh revoke retries sync with the expired access…" |
| Final upload fails (network, 5xx, 429, 400, 413) | pair kept, normal backoff, upload not spent | `session-end.test.ts`; backend `test_final_upload.py::test_a_failed_final_upload_does_not_spend_it_and_leaves_no_writes` |
| Deadline passed | 401, no upload | `test_final_upload.py::test_the_upload_is_refused_after_the_deadline` |
| Expired access token | final upload still allowed | `test_final_upload.py::test_an_expired_access_token_does_not_block_the_final_upload`; R5 |
| Admin without `user.revoke_device_sessions` | button hidden; API 403 | `W49PersonPage.tsx:80`; only the admin profile holds it |

## Tests that prove it

| Layer | File | Command | Result 2026-12-07 |
|---|---|---|---|
| Mobile | `session-end.test.ts` (12), `auth-transitions.test.ts`, `session-requests.test.ts`, `observe-sync-session.test.ts` | `cd mobile && node --experimental-strip-types --test test/<file>` | pass (part of 71/71) |
| Web | `src/devices/PhonesPage.test.tsx`, `src/people-admin/people-admin.test.tsx` | `cd web && npx vitest run <paths>` | 23/23, 10/10 pass |
| Backend | `test_final_upload.py` (14), `test_device_admin.py` (32), `test_refresh_logout.py`, `test_account_authority.py` | pytest in `wbflows-api-1`, DB `wbf_a`, `--reuse-db` | all pass (part of a 337/337 run) |

## Gaps found in this flow
- **ACC-05-G1:** no web action blocks a lost device. `POST /devices/{id}/revoke/` has no caller; W67 is read only (`web/src/devices/PhonesPage.tsx`, test "is read only"). W49 only revokes sessions, so the same phone can sign in again with the password (R12). Blocks integral test: no. Production: no while the password is safe; a stolen phone with a known password stays usable. Destination: #146 (checklist: "revoke this phone" on W67 with the final-upload choice).
- **ACC-05-G2:** W49 always reports success. The toast does not read `revoked_sessions` (`web/src/people-admin/RevokeSessionsButton.tsx:23-26`), so "signed out" shows even when the person had no phone session. No Vitest covers the button. Blocks: no. Destination: backlog.
- **ACC-05-G3:** W49 does not show the person's phones (label, version, last seen); the admin has to open W67 and filter by user. Blocks: no. Destination: backlog.
- **Phone (NO VERIFICADO, #431):** the P1 "session closed" screen and the real final upload of pending events on the S24 after a remote revoke.

## Questions for the owner
- When a courier is deactivated with unsent work on the phone, should the deactivation also allow the final upload (today it does not)?
- Should W49 sign out only the phone sessions (today) or also block the device, as a lost phone usually needs?
