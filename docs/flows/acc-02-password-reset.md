# ACC-02: password reset by email (W1)

- **Roles:** any office user with an email address on their account (anonymous on these screens). The platform admin's "invite" delivery for a new organization admin reuses the same email ([adm-06-new-organization.md](adm-06-new-organization.md)).
- **Goal:** a user who forgot their password asks for a link on W1 (`/forgot-password`), receives an email, opens `/reset-password#uid=…&token=…`, sets a new password and signs in. The answer never tells whether the address exists; the token never travels in a URL path, query or log.
- **Priority:** P2.
- **Status:** COMPLETO-RECORRIDO for the web calls and the server path (A2–A7, B1–B8, the email read from the worker's console backend), with Vitest 66/66 and pytest 50/50. **But** users created in W48 never receive the email: the reset looks up `User.email`, which W48 never fills (ACC-02-G1). The legacy path route `/reset-password/{uid}/{token}` still exists (#62).

## Diagram

```mermaid
sequenceDiagram
  actor U as User (W1 /forgot-password)
  participant W as Web
  participant API as /api/v1
  participant Q as Celery worker
  participant M as Mailbox
  U->>W: email address
  W->>API: POST /auth/password-reset/ {email}
  API-->>W: 202 (same answer for every address)
  API->>Q: send_password_reset_email (address redacted in logs)
  Q->>Q: active users with User.email = address (max 3 emails / address / hour)
  Q->>M: link WEB_BASE_URL/reset-password#uid=..&token=.. (valid 60 min, es-MX or en)
  U->>W: opens the link; the page reads the fragment and clears the address bar
  W->>API: POST /auth/password-reset/confirm/ {uid, token, new_password}
  alt bad / used / expired link
    API-->>W: 400 invalid_reset_token -> "link not valid" + new request
  else weak password
    API-->>W: 400 validation_error fields.new_password[code]
  else ok
    API-->>W: 204; phone sessions revoked, web sessions end
    W->>U: /login?notice=password-changed
  end
```

## Steps

| # | Screen | Action | Endpoint | Effect | Next | Status · evidence |
|---|---|---|---|---|---|---|
| 1 | W1 `/login` | "Forgot your password?" link (`auth/LoginForm.tsx:33`) | — | opens `/forgot-password` | 2 | COMPLETO-AUTO (Vitest `ForgotPasswordPage.test.tsx` 12/12) |
| 2 | `/forgot-password` | submit address (`auth/request-password-reset.ts:14-25`) | `POST /auth/password-reset/ {email}` | always 202, empty body; task enqueued with `argsrepr` redacted (`accounts/views.py:236-264`) | 3 | COMPLETO-RECORRIDO (A2–A4, A6, A7) |
| 3 | (worker) | build and send the email (`accounts/reset_emails.py:62-120`) | Celery `send_password_reset_email` | one email per active user with that `User.email`; link `…/reset-password#uid=…&token=…`; at most 3 per address and hour | 4 | COMPLETO-RECORRIDO (3 emails for the invited admin; none for unknown or W48 addresses) |
| 4 | `/reset-password` | open the link (`use-reset-link-fragment.ts`) | — | fragment validated (`reset-link.ts`), kept in memory, address bar replaced by `/reset-password` | 5 | COMPLETO-AUTO (Vitest `reset-link.test.ts` 21/21, `ResetPasswordPage.test.tsx` 31/31) |
| 5 | `/reset-password` | new password (`request-password-reset-confirm.ts:57-75`) | `POST /auth/password-reset/confirm/ {uid, token, new_password}` | 204; link spent; other links of that user invalid | `/login` | COMPLETO-RECORRIDO (B1–B7) |
| 6 | W1 | sign in with the new password | `POST /auth/login/` | 200, `must_change_password false` | home | COMPLETO-RECORRIDO (B8) |
| 7 | `/reset-password/$uid/$token` | legacy link format (`LegacyResetPasswordPage.tsx`, `router/router.tsx:48-53`) | same confirm call | values moved to memory, bar cleared | 5 | COMPLETO-AUTO (Vitest "a legacy path link…"); route still present (G3, #62) |

## Replay evidence (isolated stack `wbflows`, 2026-12-07/08)

Scripts outside git: `scratchpad/replay/a6/acc02a.py`, `acc02b.py` (logs `acc02a.log`, `acc02b.log`). Worker console output was read with uid and token redacted; the three links were copied into a temporary file in the container, used, and deleted. No password, uid or token was printed.

- **Setup:** W48 user `wbf-a6-85812c` (courier, center C-DEMO-01, `work_email wbf-a6-85812c@example.test`), forced password change done. Platform admin added `wbf-a6-85812c-adm` (email `…-adm@example.test`, delivery `invite`) to organization `wbf-b3-f3b9` → 201, `temporary_password` null.
- **A2:** malformed address → 400 `validation_error`.
- **A3:** unknown address → 202, empty body. Worker task ran, no email.
- **A4:** the W48 user's `work_email` → 202. Worker task ran, **no email** (G1).
- **A5/A6/A7:** the invitation, then two requests for the admin's address (the second in upper case with spaces) → 202 each; the worker console shows 3 emails `To: wbf-a6-85812c-adm@example.test`, subject "Restablece tu contraseña de Wolbachia" (es-MX), link `http://localhost:5173/reset-password#uid=<redacted>&token=<redacted>`.
- **B1:** tampered token → 400 `invalid_reset_token`.
- **B2:** `12345678` → 400 `validation_error`, `new_password: [password_too_common, password_entirely_numeric]`. **B3:** password like the username → `password_too_similar`. The link stays usable after B1–B3.
- **B4:** a valid body plus an unknown field `extra` → **204**: the password was set (G2).
- **B5/B6:** the same link again → 400 `invalid_reset_token` (spent).
- **B7:** the older invitation link → 400 `invalid_reset_token` (the password hash changed).
- **B8:** web login with the new password → 200, organization `wbf-b3-f3b9`, profile `admin`, `must_change_password false`; logout 204.

## Lists, states and validations
- `/forgot-password` always shows "sent" after a 2xx; failures are `rateLimited` (429), `network`, `server` (`use-forgot-password-form.ts`).
- `/reset-password`: invalid or missing fragment → "link not valid" with a link back to `/forgot-password` (`ResetLinkInvalid.tsx`); password validator codes map to catalog keys (`request-password-reset-confirm.ts:22-27`); the page ignores a late answer after leaving it.
- Server: 5 requests per address (IP) per hour (`THROTTLE_PASSWORD_RESET_RATE`), 20 confirms per hour; 3 emails per address and hour; token life 3600 s (`config/settings/base.py:164-190`). Address comparison is case-insensitive (A7).
- Production refuses to start without `EMAIL_URL`, `DEFAULT_FROM_EMAIL` and an `https://` `WEB_BASE_URL` (`config/settings/prod.py:18-24`). Dev uses the console backend.

## Mid-flow failures

| Failure | Behaviour | Evidence |
|---|---|---|
| Broker down when requesting | still 202; error logged without the address | `test_request_stays_202_when_the_broker_is_down` |
| SMTP failure | logged with user id only; other recipients still get theirs | `test_a_delivery_failure_is_logged_without_the_address_and_does_not_raise` |
| Link expired / used / of another user | 400 `invalid_reset_token`, same generic message | B1, B6, B7; `test_an_expired_link_is_refused`, `test_a_token_of_another_user_does_not_work` |
| Two tabs confirm with the same link | only one wins | `test_two_concurrent_resets_with_the_same_token_only_one_wins` |
| Open sessions | phone sessions revoked in every organization, web session ends | `test_confirm_revokes_device_sessions_in_every_organization`, `test_confirm_ends_the_web_session` |
| No network on the web | `network` failure, form kept | Vitest `ForgotPasswordPage.test.tsx`, `ResetPasswordPage.test.tsx` |

## Tests that prove it

| Layer | File | Command | Result 2026-12-07 |
|---|---|---|---|
| Web | `src/auth/ForgotPasswordPage.test.tsx`, `ResetPasswordPage.test.tsx`, `reset-link.test.ts`, `request-password-reset-confirm.test.ts` | `cd web && npx vitest run <paths>` | 12/12, 31/31, 21/21, 2/2 pass |
| Backend | `tests/test_password_reset.py` (50 tests) | pytest in `wbflows-api-1`, DB `wbf_a`, `--reuse-db` | all pass (part of a 232/232 run of 15 files, 4 min 51 s) |
| Mobile | none: the phone has no reset (the inventory lists no mobile call to `password-reset`); couriers get a temporary password from W48 | — | — |

## Gaps found in this flow
- **ACC-02-G1:** users created in W48 can never reset their password by email. W48 stores the address only in `Personnel.work_email` (`backend/accounts/personnel_services.py:240-262`; `User(username=…)` with no email), while the reset looks up `User.email` (`backend/accounts/reset_emails.py:108`). A4 sent nothing. Only seed users and admins created by the platform admin have `User.email` (ORM count: 18 of 20 users; the 2 without are W48 users). The documented promise "users created without a password can set their first one" (`reset_emails.py:100-101`) therefore never applies to them, and critical-alert emails hit the same empty field (ADM-07-G3). Blocks integral test: yes (reset for a newly created office user). Production: yes. Destination: new issue (defect: fill `User.email` from `work_email`, or look up by work email) — lead decides; or #431 checklist.
- **ACC-02-G2:** the confirm endpoint ignores unknown fields (B4 → 204), unlike the strict payloads elsewhere (`accounts/serializers.py:111-127` is a plain `Serializer`). Harmless today. Blocks: no / no. Destination: backlog.
- **ACC-02-G3:** the legacy path route `/reset-password/$uid/$token` still exists (`web/src/router/router.tsx:48-53`, `auth/LegacyResetPasswordPage.tsx`). Its own comment limits it to one token lifetime after #58. Blocks: no / no (no email builds that shape any more). Destination: #62.
- **ACC-02-G4:** the invitation of a new admin is the plain reset email ("Restablece tu contraseña…", `accounts/templates/accounts/email/password_reset_*`), so a new admin gets a "reset your password" message for an account they never used. Blocks: no / no. Destination: backlog.
- **Note (#431):** on `wbflows` the link points to `http://localhost:5173` (dev default of `WEB_BASE_URL`), not the stack's web port 5180. Set `WEB_BASE_URL` in the integral-test stack so the emailed link opens the right web.

## Data left on `wbflows`
- User `wbf-a6-85812c` (courier, C-DEMO-01; password changed, used by ACC-09 and PEO-03/04).
- User `wbf-a6-85812c-adm`, admin of organization `wbf-b3-f3b9`, password set through the reset; one platform audit entry for the added admin.
- Five reset requests from the container address within one hour (the per-address throttle is 5/hour: further requests from the container get 429 until about 00:56 UTC).

## Questions for the owner
- Should W48 ask for the login email (and use it for resets and critical alerts), or should the reset use the work email?
- Should couriers be able to reset from the phone, or is "ask your admin for a temporary password" the rule?
