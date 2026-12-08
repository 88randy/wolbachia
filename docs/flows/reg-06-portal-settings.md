# Flow REG-06: public portal settings (/regulatory/portal-settings)

- **Roles:** README lists regulatory, but the route and API need `portal.manage` (`web/src/regulatory/routes.tsx:62`, `backend/privacy/views.py:420`), which only the admin profile holds (`backend/privacy/permissions.py:20-21`). Effect seen by anyone in POR-01.
- **Goal:** switch the public portal on or off and choose which of the six indicators it publishes; copy or open the public address.
- **Priority:** P2.
- **Status:** PARCIAL. Read, save, enable/disable and per-section effects are COMPLETO-RECORRIDO by API as admin. A body without `enabled` crashes with 500 (G1). The regulatory profile cannot open the screen (G2). Nobody can tell who published or withdrew the portal (G3). The screen has no Vitest test (UI NO VERIFICADO).

## Diagram

```mermaid
sequenceDiagram
  actor A as Admin (portal settings)
  participant API as /api/v1
  actor P as Public (POR-01)
  A->>API: GET /portal-settings/
  API-->>A: one object {enabled, indicators[], updated_at}
  A->>API: PUT /portal-settings/update/ {enabled, indicators[]}
  API-->>A: 200 saved (indicators de-duplicated and sorted)
  P->>API: GET /portal/<slug>/… → 200 with enabled sections, 404 when off or section off
```

## Steps

| # | Screen | Action | Endpoint | Effect | Next | Status · evidence |
|---|---|---|---|---|---|---|
| 1 | `/regulatory/portal-settings` | open | `GET /portal-settings/` (`reg-queries.ts:230`) | switch + 6 checkboxes + public address | 2 | API COMPLETO-RECORRIDO (R0); UI NO VERIFICADO |
| 2 | same | choose indicators, save | `PUT /portal-settings/update/` (`PortalSettingsForm.tsx:33-41`) | saved; portal shows only those sections | POR-01 | API COMPLETO-RECORRIDO (R4); UI NO VERIFICADO |
| 3 | same | switch off, save | same | portal answers 404 | POR-01 | COMPLETO-RECORRIDO (R5) |
| 4 | same | "Open portal" / copy address | `/portal/<slug>` from `useMe().organization.slug` | — | POR-01 | NO VERIFICADO (code read) |

## Replay evidence (isolated stack `wbflows`, 2026-12-07)

Script: `scratchpad/replay/b6/reg06.py`.

- **R0:** admin `GET /portal-settings/` → 200 one object: `enabled: true`, 6 indicators. Regulatory and government → 403.
- **R1:** unknown indicator `rfc_list` → 400 `invalid_choice` on `indicators.1`.
- **R2:** body without `enabled` → **500** `server_error` (log: `KeyError: 'enabled'` at `payload.validated_data["enabled"]`).
- **R3:** `enabled: true, indicators: []` → 200; the public home then answers 200 with no figures (the web form blocks this case with `needsIndicator`, the API does not).
- **R4:** `["releases_total", "readings_total", "releases_total"]` → 200 saved as `["readings_total", "releases_total"]`; public home lists only those two; `releases-by-week/` and `coverage/` → 404.
- **R5:** `enabled: false` → public home 404.
- **R6/R7:** regulatory and government `PUT` → 403.
- **R8:** restored the original six indicators, enabled; public home 200 again. **R9:** `POST /portal-settings/` → 405.

## Lists, states and validations
- One row per organization; absent row = `{enabled: false, indicators: [], updated_at: null}` (`views.py:424-426`).
- Indicators must be in the fixed list; duplicates collapse. Empty list with `enabled: true` is accepted by the API.
- The address is built from the org slug; no organization id in the URL.

## Mid-flow failures

| Failure | Behaviour | Evidence |
|---|---|---|
| Missing field in the body | 500 instead of 400 | R2 (G1) |
| Permission missing | route guard + 403 | R6, R7 |
| Session expired | shared `useRegAction` reports the session error | code read (`use-reg-action.ts`) |

## Tests that prove it

| Layer | File | Command | Result 2026-12-07 |
|---|---|---|---|
| Backend | `test_regulatory_screens.py` (public activation), `test_portal_privacy_439.py` | pytest in `wbflows-api-1`, DB `wbf_b`, `--reuse-db` (12 files) | 127 passed |
| Web | none for `PortalSettingsPage` / `PortalSettingsForm` | — | — |

## Gaps found in this flow
- **REG-06-G1:** `PUT /portal-settings/update/` without `enabled` returns 500. The serializer's `enabled` comes from a model field with a default, so it is optional, and the view reads `validated_data["enabled"]` (`backend/privacy/views.py:437`). Blocks integral test: no (the web always sends it). Production: no, but it is an unhandled error on an admin endpoint. Destination: #431 (checklist: make `enabled` required or default it; also refuse `enabled: true` with no indicators).
- **REG-06-G2:** only the admin holds `portal.manage`; the regulatory profile, named as the owner of this screen, gets 403 and does not see it in its area home (`backend/privacy/permissions.py:20-21`, `web/src/regulatory/regulatory-home.ts:86`). Blocks integral test: yes if the script has regulatory publish the portal. Destination: #431 (checklist: owner decision).
- **REG-06-G3:** publishing or withdrawing public content leaves no author and no history: `PortalSettings` keeps only `updated_at` (`backend/privacy/models.py:86-95`); no access-log entry. Blocks: no. Production: yes for accountability. Destination: #431 (checklist: record author and a settings history, shown in W60).
- **REG-06-G4:** OpenAPI types `GET /portal-settings/` as an array (`packages/api-client/openapi.yaml:15494-15501`) while the view returns one object; the web double-casts (`web/src/regulatory/reg-queries.ts:228-230`). Blocks: no. Destination: backlog.
- **REG-06-G5:** no Vitest test for the settings page. Blocks: no. Destination: #431 (checklist).
- **Data left on `wbflows`:** portal settings of `demo` restored to the original (enabled, all six indicators); `updated_at` changed to 2026-12-08T00:16:35Z (UTC).

## Questions for the owner
- Who publishes the public portal: the admin only (today) or the regulatory officer?
- Should switching the portal on or off require a reason and appear in the access log?
