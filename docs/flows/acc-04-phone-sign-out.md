# Flow ACC-04: courier signs out on the phone

- **Roles:** courier (mobile).
- **Goal:** the courier ends the phone session without losing unsent work, and the server revokes the device session.
- **Priority:** P1.
- **Status:** in progress. On master (4c6456d0) the phone has no sign-out. Another session is implementing it on branch `develop-mobile-logout`, whose latest commit is c55c1c15 "feat(mobile): add courier sign-out with sync-first guard", not merged. This is not a new gap.

## What exists on master
| Layer | Piece | Status · evidence |
|---|---|---|
| Backend | `POST /api/v1/auth/logout/` (`backend/accounts/views.py:294`): ends the web session or revokes the device session of the Bearer token. It is idempotent (204 with no active session) and accepts an expired or already revoked token. | COMPLETO-AUTO (backend auth tests; see [acc-03-phone-sign-in.md](acc-03-phone-sign-in.md)) |
| Mobile | no caller of `auth/logout` in `mobile/src` on master | FALTANTE on master, in progress on the branch |
| Web | an admin can end a lost phone's session from W49 | see [acc-05-lost-phone.md](acc-05-lost-phone.md) |

## Expected flow (from the branch title; to be verified when it merges)

```mermaid
sequenceDiagram
  actor C as Courier
  participant M as Phone
  participant API as Backend
  C->>M: Settings (P31), "Sign out"
  M->>M: guard: pending outbox events?
  alt pending events
    M->>API: POST /field/sync/ (send first)
  end
  M->>API: POST /auth/logout/ (Bearer)
  API-->>M: 204 (device session revoked)
  M->>M: clear local session, back to P1
```

## For the integral test (#431)
- After the branch merges: sign out with pending events (they must reach the server first), sign out offline (what the guard says), then sign in again.
- Physical phone: P31 button, offline behaviour, return to P1.

## Gaps
None new. The flow is tracked by the other session's branch.
