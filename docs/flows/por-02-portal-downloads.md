# Flow POR-02: portal downloads and API access (W71)

- **Roles:** government (`portal.read`, the only code it holds) and the public; the admin issues institution keys in W66 (see [adm-03-api-keys.md](adm-03-api-keys.md)).
- **Goal:** under the portal's "Downloads" tab, a government user gets fixed reports (weekly indices, Wolbachia prevalence, releases per permit, review coverage) as PDF or CSV, each with its cut-off date, and reads how their technical team can use the institution API with a key handed out by the admin (`docs/web-screens.md:107`, `design/web/screens/W71-portal-downloads.png`).
- **Priority:** P3.
- **Status:** FALTANTE. There is no W71 route, page or download endpoint: the portal has only home, trends and map (`web/src/portal/routes.tsx:29-33`). The only public download is the client-side CSV of weekly releases in W70 (POR-01). The "API access" part exists as the institution API (ADM-03, COMPLETO-RECORRIDO) and a repository document (`docs/institution-api.md`), not as a portal page.

## Diagram

```mermaid
sequenceDiagram
  actor G as Government / public
  participant W as Web /portal/demo
  participant API as API
  G->>W: /portal/demo (W69), /trends, /map (W70)
  W->>API: GET /portal/demo/, /releases-by-week/, /coverage/
  G->>W: W70 "Download CSV" (built in the browser, weeks-csv.ts)
  Note over G,W: Missing: /portal/demo/downloads (W71) with per-report PDF/CSV and cut-off
  Note over G,API: Missing: any report download endpoint under /api/v1/portal/
  actor I as Institution system
  I->>API: GET /institution/<indicator>/ (Bearer key from W66, see ADM-03)
```

## Steps

| # | Screen | Action | Endpoint | Effect | Next | Status · evidence |
|---|---|---|---|---|---|---|
| 1 | Portal nav (`PortalNav.tsx`) | open "Downloads" | none | no tab, no route | — | FALTANTE (`web/src/portal/routes.tsx:29-33`; `docs/flows/inventory.md:444`) |
| 2 | W71 (not built) | download weekly indices, prevalence, releases per permit, coverage as PDF/CSV with cut-off | none under `/api/v1/portal/` | — | — | FALTANTE (D1) |
| 3 | W70 trends (POR-01) | "Download CSV" of weekly releases | data from `GET /portal/{slug}/releases-by-week/`, file built client-side (`web/src/portal/weeks-csv.ts:28`) | CSV keeps "protected" cells | — | COMPLETO-AUTO (Vitest `portal-privacy.test.tsx` CSV case) |
| 4 | W71 "API access" (not built) | read the docs | `docs/institution-api.md` (repository only) | — | — | FALTANTE as a page; the API itself is COMPLETO-RECORRIDO in ADM-03 |
| 5 | Sidebar "Public portal" for a signed-in government user (`web/src/shell/SidebarPortalItem.tsx:20`) | open the portal | — | same public pages | — | NO VERIFICADO (no browser in this run; code read) |

## Replay evidence (isolated stack `wbflows`, 2026-12-07)

Script `scratchpad/replay/a8/por02.py` (outside git).

- **D1 (anonymous):** `GET /portal/demo/` → 200 JSON. `GET /portal/demo/downloads/`, `/reports/`, `/export/` → 404 (no route). `releases-by-week/?format=csv` and `coverage/?format=pdf` → 404 JSON `not_found`: no server-side format.
- **D2 (`demo-government`, web session):** `/me/` permissions `["portal.read"]`, scope all centers. `/export/` (W57 official exports), `/export-log/`, `/portal-settings/`, `/api-keys/` → 403. `/institution/coverage/` with the session → 401 `invalid_key` (by design: browser sessions confer no institution access).
- **D3:** portal settings (admin) `enabled: true` with all 6 indicators; no setting exists for downloads.
- The protected figures (every non-zero value suppressed on the demo) are documented in POR-01; any W71 report built on the same mask would publish the same `null` values today (POR-01-G1).

## Lists, states and validations
- Nothing to list: no report catalog exists.
- What W71 would need (from the spec, not built): a fixed report list, one cut-off per report, PDF and CSV per report, the same suppression mask as the portal, and an access-log entry per download ("every query and download is recorded" in the design footer).

## Mid-flow failures

| Failure | Behaviour | Evidence |
|---|---|---|
| Portal switched off | portal pages and APIs → 404 | POR-01, REG-06 |
| Abuse of public endpoints | 30 requests/min per IP | POR-01 T1 |
| Download failures | not applicable (no download) | — |

## Tests that prove it

| Layer | File | Command | Result 2026-12-07 |
|---|---|---|---|
| Web | `src/portal/portal-privacy.test.tsx` (5; one covers the W70 CSV) | `cd web && npx vitest run src/portal` | 5/5 pass (part of a 52/52 run) |
| Backend | `test_portal_privacy_439.py` (6) | pytest in `wbflows-api-1`, DB `wbf_a`, `--reuse-db` | 6/6 pass (part of a 124/124 run of 6 files) |
| Web / backend for W71 | none | — | — |

## Gaps found in this flow
- **POR-02-G1:** no W71 page and no report downloads. The portal routes are home, trends and map only (`web/src/portal/routes.tsx:29-33`), and `/api/v1/portal/` has no report or file endpoint (D1). The spec row itself records "no new download capability" for #440 (`docs/web-screens.md:107`). Blocks integral test: yes for journey R10's download step. Production: yes if the government expects official reports from the portal. Destination: #457 (checklist: W71 downloads reusing its PDF renderer and the portal suppression mask), after Q1.
- **POR-02-G2:** the "API access" documentation lives only in the repository (`docs/institution-api.md`); the portal has no page or link to it, and the "View documentation" button of the design has no target. Blocks: no / no. Destination: #457 together with G1.
- **POR-02-G3:** the signed-in government user has nothing beyond the public portal: `portal.read` guards no view and no download (`docs/flows/inventory.md:338`; D2). Same owner question as POR-01. Blocks: no. Destination: #431 (seed/role decision).
- **POR-02-G4:** the design footer promises that "every query and download is recorded"; public portal reads are not logged per user (anonymous). Blocks: no. Destination: owner question; if needed, #457 with G1.

## Questions for the owner
1. Must the portal offer downloadable reports (which ones, PDF and/or CSV), or is the W70 CSV plus the institution API enough?
2. Are downloads public or only for the signed-in government user? If signed-in, what should `portal.read` unlock?
3. Should the institution API documentation be published in the portal?

## Data left on `wbflows`
- None (read-only replay; the per-IP portal throttle counter expires in 60 s).
