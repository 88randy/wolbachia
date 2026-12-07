# Flow FLD-24: app update, published and minimum version, signed APK (W67)

- **Roles:** admin (web W67), courier (mobile).
- **Goal (per `docs/web-screens.md` W67 and the "internal distribution" decision in `CLAUDE.md`):** the admin uploads a signed APK with notes, marks it as published and sets a minimum version; phones learn about it from the company server, update (ideally from inside the app), and a phone below the minimum is stopped. W67 lists phones with their version.
- **Priority:** P1.
- **Status:** FALTANTE. Only the phones list with the version each phone reported at sign-in exists (COMPLETO-RECORRIDO). There is no version model, endpoint, screen, phone check or signed build.

## Diagram

```mermaid
sequenceDiagram
  actor A as Admin (W67)
  participant API as /api/v1
  participant M as Phone
  M->>API: POST /auth/login/ {..., app_version} (exists)
  API->>API: Device.app_version, last_seen_at (exists)
  A->>API: GET /devices/?ordering=app_version (exists: W67 phones list)
  Note over A,API: MISSING: upload signed APK + notes, publish, set minimum version
  Note over M,API: MISSING: phone reads published/minimum version, downloads, installs, blocks below minimum
```

## Steps

| # | Screen | Action | Endpoint | Effect | Next | Status · evidence |
|---|---|---|---|---|---|---|
| 1 | P1 | phone signs in | `POST /auth/login/` with `app_version` = `package.json` version (`mobile/src/app/create-services.ts:234`, `auth/create-auth.ts:77`) | `Device.app_version` set (`backend/accounts/services.py:160`) | 2 | COMPLETO-RECORRIDO (R1) |
| 2 | W67 `/settings/phones` | list phones with version, search and sort by version | `GET /devices/?search&ordering&is_revoked&page` (`web/src/devices/phones-query.ts`) | table: person, phone, version, last seen, status | — | COMPLETO-RECORRIDO (R1) + Vitest `PhonesPage.test.tsx` 23/23 |
| 3 | W67 | upload a signed APK with notes, publish it | none | — | — | FALTANTE (G1, G2) |
| 4 | W67 | set the minimum version | none | — | — | FALTANTE (G1) |
| 5 | phone | learn about a new version, download and install it | none | — | — | FALTANTE (G1) |
| 6 | phone | below the minimum: blocked with a message | none (no reference to a minimum version in `mobile/src`) | — | — | FALTANTE (G1) |

## Replay evidence (isolated stack `wbflows`, 2026-12-07)

Script `scratchpad/replay/a2/acc_peo.py` (run 3).

- **R1:** phone logins with `app_version wbf-a2-0.0.1` → `GET /devices/?ordering=-last_seen_at&page_size=5` → versions `['', 'wbf-a2-0.0.1', 'wbf-a2-0.0.1', 'wbf-a2-0.0.1', 'wbflows-replay']` (one real-seed device has no version); `GET /devices/?search=wbf-a2-0.0.1` → 4. The phones' `label` is empty unless the client sends one (ACC-03-G3).
- **R2:** guessed paths `/app-versions/`, `/mobile/releases/`, `/apk/`, `/settings/app-version/` → 404. More conclusive: `packages/api-client/openapi.yaml` (430 operations) has no app-version, release or APK path; `backend/` has no model for it (only `Device.app_version`, `backend/accounts/models.py:38`).
- Build: `.github/workflows/mobile-apk.yml` builds a **debug** APK only (no release variant, no signing step); `mobile/app.json` pins `version 0.1.0`, `versionCode 1`.

## Lists, states and validations
- W67 phones list: see ACC-05 (server paging, search over label, serial, app_version and member username, ordering by app_version among others, read only).
- `Device.app_version` changes only at login (`backend/accounts/services.py:160`); refresh and sync do not report it (G3).

## Mid-flow failures
Not applicable: the update flow does not exist. For revoked phones see ACC-05.

## Tests that prove it

| Layer | File | Command | Result 2026-12-07 |
|---|---|---|---|
| Web | `src/devices/PhonesPage.test.tsx` ("shared address forwards … visible version ordering", "is read only: no revoke, upload or version controls") | `cd web && npx vitest run src/devices` | 23/23 pass |
| Backend | `test_device_admin.py` (32), `test_login.py` (device registration) | pytest in `wbflows-api-1`, DB `wbf_a`, `--reuse-db` | all pass (part of a 337/337 run) |
| Mobile | `auth-api.test.ts` "sends device-bound login and refresh bodies anonymously, including the build version on login" | node test runner | pass |

## Gaps found in this flow
- **FLD-24-G1:** nothing implements the update channel: no published or minimum version, release notes, APK storage or download endpoint, no W67 section, no phone check or in-app update, no block below the minimum. Evidence: OpenAPI and `backend/` (R2), `web/src/devices/` (phones list only), no minimum-version reference in `mobile/src`. Blocks integral test: no (APK installed by adb). Production: yes (CLAUDE.md "Distribución interna… actualizaciones desde el servidor de la empresa"). Destination: #146 (checklist: version model + endpoints, W67 upload/publish/minimum, phone check and install, below-minimum block).
- **FLD-24-G2:** no signed release build. CI builds a debug APK (`.github/workflows/mobile-apk.yml`), version and versionCode are fixed in `mobile/app.json`. Blocks: integral test no; production yes. Destination: #146 (signing key custody and versioning per build).
- **FLD-24-G3:** the version shown on W67 can be stale. `Device.app_version` is written only at login (`backend/accounts/services.py:160`), and refresh tokens slide for 30 days, so a phone updated in place keeps showing its old version. Blocks: no. Destination: #146 (send `app_version` on refresh or sync).
- **FLD-24-G4:** phones have no human name in W67 (no `label` sent, ACC-03-G3). Destination: #146.

## Questions for the owner
- Must a phone below the minimum version stop all capture, or only warn and keep capturing offline until it can update?
- Who holds the APK signing key (PYROBYTE or the client), and where is it kept?
- Is the update installed by the courier from inside the app, or only by IT in dedicated-device mode?
