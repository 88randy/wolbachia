# Flow ADM-05: phones list (W67)

- **Roles:** admin (web W67 `/settings/phones`, `device.read`). Supervisor, coordinator and regulatory have no access.
- **Goal:** see every phone that signed in to the organization: label, serial, app version, last user, last seen, revoked state; search, filter and sort it on the server. Published/minimum app version and signed APK upload, also part of W67 in the design, are covered by [FLD-24](fld-24-app-update.md). Revoking a lost phone is [ACC-05](acc-05-lost-phone.md).
- **Priority:** P2.
- **Status:** COMPLETO-RECORRIDO for the phones list: the exact W67 calls were replayed (P1–P3) and `PhonesPage.test.tsx` passes. The rest of W67 (versions, APK) is FALTANTE (FLD-24-G1, P4). The list is read only (ACC-05-G1).

## Diagram

```mermaid
sequenceDiagram
  actor A as Admin (W67)
  participant API as /api/v1/devices/
  A->>API: GET ?page&page_size&search&is_revoked&ordering
  API-->>A: label, serial, app_version, last_user_username, last_seen_at, is_revoked, revoked_at/by
  Note over A,API: no revoke, version or APK action on the screen (ACC-05, FLD-24)
```

## Steps

| # | Screen | Action | Endpoint | Effect | Next | Status · evidence |
|---|---|---|---|---|---|---|
| 1 | W67 | open, page through | `GET /devices/?page&page_size` (`web/src/devices/phones-query.ts:12-35`) | server page, default order `-created_at` | 2 | COMPLETO-RECORRIDO (P1) + Vitest |
| 2 | W67 | search label/serial/version/username; filter revoked; sort label/serial/version/last seen/created | same, `search`, `is_revoked`, `ordering` | filtered page | — | COMPLETO-RECORRIDO (P1b–P1d) + Vitest |
| 3 | W67 | see published/minimum version, upload APK | none (`/app-versions/` → 404) | — | — | FALTANTE (FLD-24-G1) |
| 4 | W67 | revoke a phone | `POST /devices/{id}/revoke/` exists, no caller | — | — | FALTANTE in the web (ACC-05-G1) |

## Replay evidence (isolated stack `wbflows`, 2026-12-07)

Script `scratchpad/replay/a7/reg_adm.py`, web session of `demo-admin`. Read only.

- **P1:** `GET /devices/?page_size=5&ordering=-last_seen_at` → 200, `count 158` (mostly replay logins of all agents); keys `app_version, created_at, id, is_revoked, label, last_seen_at, last_user, last_user_username, revoked_at, revoked_by, serial`.
- **P1b:** `is_revoked=true` → 1 (the ACC-05 replay phone). **P1c:** `search=wbflows-replay` (app version) → 148. **P1d:** `ordering=secret` → 400 `ordering invalid`.
- **P2:** `GET /devices/{id}/` → 200 (not used by the web).
- **P3:** `demo-supervisor`, `demo-coordinator`, `demo-regulatory` → 403.
- **P4:** `GET /app-versions/` → 404: no version endpoint exists.

## Lists, states and validations
- Server paging, search (label, serial, app version, username of a same-organization member), `is_revoked` filter, ordering by `label|serial|app_version|last_seen_at|created_at` with a stable id tie (`backend/accounts/views.py:324-338`).
- Unknown ordering → 400; the web only offers the allowed columns (`phones-table.ts`).
- `app_version` changes only at login (FLD-24-G3); `label` is empty unless the phone sends one (ACC-03-G3).

## Mid-flow failures

| Failure | Behaviour | Evidence |
|---|---|---|
| Permission revoked | 403; route guard shows no-permission state | P3; `PhonesPage.test.tsx` |
| Session expired | shared list session handling | `PhonesPage.test.tsx` |
| Empty result | empty state with "clear filters" | `PhonesPage.test.tsx` |

## Tests that prove it

| Layer | File | Command | Result 2026-12-07 |
|---|---|---|---|
| Web | `src/devices/PhonesPage.test.tsx` (23, incl. "is read only") | `cd web && npx vitest run src/devices …` | pass (part of an 11-file, 89/89 run) |
| Backend | `test_device_admin.py` (38) | pytest in `wbflows-api-1`, DB `wbf_a`, `--reuse-db` | pass (part of a 171/171 run) |
| e2e | `web/e2e/phones.spec.ts` | CI only | not run locally |

## Gaps found in this flow
- **ADM-05-G1:** W67 has no app version or APK section and the backend has no endpoint (P4). Same gap as FLD-24-G1. Blocks: integral test no (APK by adb); production yes. Destination: #146.
- **ADM-05-G2:** only admin holds `device.read` (`backend/organizations/defaults.py`), so supervisors cannot see which of their couriers' phones stopped syncing, and they never get `device.not_uploading` notices (inventory finding 9). Blocks: no. Destination: owner question, then backlog.
- **ADM-05-G3:** every replay or test login creates a new device row (158 on the stack, 148 from `wbflows-replay`), with no way to hide or archive stale phones. Blocks: no (stack data). Production: low. Destination: backlog.
- **Data left on `wbflows`:** none (read only; the four web logins of this script create sessions, not devices).

## Questions for the owner
- Should supervisors see the phones of their center (read only) to chase couriers who stopped syncing?
