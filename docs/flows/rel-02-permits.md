# REL-02: permits, table and map (W44), with REL-01 permit types (W43)

- **Roles:** regulatory (W43 `/releases/permit-types`, W44 `/releases/permits`, W45 `/releases/permits/<code>`; `permit.manage`, `permit.suspend`), admin (same plus `field.upload`). Supervisor and coordinator have no `permit.manage` and get 403. Couriers receive every permit in their scope in bootstrap `permits[]`.
- **Goal:** the regulatory officer registers permit types (with their GPS accuracy requirement) and permits (number, authority, official document, zone polygon, validity) per quadrant, sees them as a table and on a map with their status and what blocks them, and the phones download them as release authority.
- **Priority:** P1 (REL-01: P2).
- **Status:** PARCIAL. Types (W43), the permit list, the record, the document download and the phone download are COMPLETO-RECORRIDO (P1–P13) with Vitest green. Creating a permit is FALTANTE for the regulatory profile: it needs `field.upload` to send the official document, and regulatory does not have it (REL-02-G1). As admin, creation is COMPLETO-RECORRIDO.

## Diagram

```mermaid
sequenceDiagram
  actor R as Regulatory (W43 / W44 / W45)
  actor A as Admin
  participant API as API
  participant M as Phones (bootstrap permits[])
  R->>API: GET /permit-types/ ; POST /permit-types/ {code, name, requirements: {max_gps_accuracy_m}}
  R->>API: GET /permits/?page&page_size=25&search&ordering (table + map of the page)
  R->>API: POST /field/uploads/ (official document) -> 403 for regulatory (G1)
  A->>API: POST /field/uploads/ -> PUT content -> finalize (verified PNG/JPEG/PDF)
  A->>API: POST /permits/ {code, quadrant, type, number, authority, official_document, document_attestation, geometry, valid_from, valid_to}
  R->>API: GET /permits/?code= -> GET /permits/{id}/ (W45) ; GET /permits/{id}/versions/{rev}/document/
  M->>API: GET /field/bootstrap/ -> permits[] {geometry, requirements, validity, blocked_by, capture}
```

## Steps

| # | Screen | Action | Endpoint | Effect | Next | Status · evidence |
|---|---|---|---|---|---|---|
| 1 | W43 | list types | `GET /permit-types/?page&page_size=25` (`permits-query.ts:40-52`) | `PT-MER {max_gps_accuracy_m: 15}` | create | COMPLETO-RECORRIDO (P1) |
| 2 | W43 sheet | create a type without the GPS requirement | `POST /permit-types/` | 400 `invalid_requirements` | — | COMPLETO-RECORRIDO (P2) |
| 3 | W43 sheet | create type `WBF-B-TYPE`, 20 m | same | 201; same code again → 409 `permit_type_code_conflict` | W44 | COMPLETO-RECORRIDO (P3, P3b) + Vitest `w-27.test.tsx` "first use explains what a type is for and creates it with its GPS requirement" |
| 4 | W44 table + map | list, search, order | `GET /permits/?page&page_size=25&search&ordering` (`permits-query.ts:54-60`) | rows with `code, quadrant_code, type_name, current_version, blocked_by, suspension, revision`; map draws the polygons of this page | create | COMPLETO-RECORRIDO (P5, P5b, P5d) + Vitest "the list states status, zone, validity and which condition blocks" |
| 5 | W44 "New permit" | regulatory picks the document | `POST /field/uploads/` (`permit-document-upload.ts:34-48`) | 403 `permission_denied` | — | FALTANTE (P6, REL-02-G1) |
| 6 | W44 "New permit" | admin uploads a PNG, fills the form, saves | uploads + `POST /permits/` (`permit-requests.ts:13-18`) | dates reversed → 400 `invalid_interval`; unverified document → 409 `permit_document_not_ready`; valid → 201 `PERMIT-WBF-B08` rev 1 | W45 | COMPLETO-RECORRIDO (P7, P8) |
| 7 | W45 | open by code; download the document | `GET /permits/?code=&page=1` → `GET /permits/{id}/` (`permits-query.ts:63-79`); `GET /permits/{id}/versions/1/document/` | detail; download 200 `image/png`, `attachment`, `private, no-store`; unknown revision → 404 | REL-03 | COMPLETO-RECORRIDO (P9–P11) |
| 8 | phones | bootstrap | `GET /field/bootstrap/` | every courier (courier-6 of Q-MER-08 and courier-1 of Q-MER-01/02) gets the new permit with `geometry, requirements, valid_from/to, blocked_by, capture {devices, tasks}` | P18 | COMPLETO-RECORRIDO (P12); REL-02-G3 |

## Replay evidence (isolated stack `wbflows`, 2026-12-07)

Scripts `rel02.py`, `rel02b.py` (scratchpad `replay/b2`). `demo-regulatory`, `demo-admin`, `demo-supervisor-2`, couriers 6 and 1.

- **Roles:** regulatory holds `permit.manage`, `permit.suspend`, `release.read`, scope all/all, and no `field.upload`. Supervisor `GET /permit-types/` → 403.
- **P1–P3b:** see steps 1–3.
- **P5:** 6 seed permits, all valid (`blocked_by: []`). `search=MER-0` → 6, `code=PERMIT-MER-05` → 1, `ordering=-number` → 400 (allowed: `code`, `created_at`).
- **P6:** regulatory upload authorize → 403, so the form cannot produce `official_document`.
- **P7–P8:** admin: a fake PDF → finalize 400 `upload_invalid_pdf` (real PDF parsing works); a PNG → `verified`. Reversed dates → 400; create → 201 `PERMIT-WBF-B08` on Q-MER-08 (polygon = the quadrant ring, valid from yesterday to +60 days, type `WBF-B-TYPE`).
- **P9–P11:** regulatory sees it (count 1): `center_code C-DEMO-01`, `quadrant_code Q-MER-08`, `revision 1`, `blocked_by []`, `suspension null`. Document download 200 with `Content-Disposition: attachment; filename="permit-document-1"`, `Cache-Control: private, no-store`.
- **P12:** courier-6 and courier-1 bootstraps both list 7 permits, including PERMIT-WBF-B08 with `capture {devices: [], tasks: []}`.
- **Data left changed:** permit type `WBF-B-TYPE` (20 m); permit `PERMIT-WBF-B08` on Q-MER-08 (later suspended in REL-03, permanently); two orphan uploads of the admin (one invalid PDF, one PNG).

## Lists, states and validations
- **W43:** server paging 25, search `code|name`, ordering `code|name|created_at`. Creation needs a whole-organization scope; otherwise the button is disabled with the reason (Vitest "a type without whole-organization scope is disabled with the reason on screen"). The only requirement is `max_gps_accuracy_m` (`backend/releases/services.py:44-55`). Types have no edit or void.
- **W44:** server paging 25, search `code`, ordering `code|created_at`, default `-created_at`. Status = valid / expired / suspended from `blocked_by` (`permit-status.ts`; Vitest `permit-pure.test.ts` "suspended wins over expired; no blocker is valid"). The map draws only the rows of the current page (`PermitsMap.tsx:17-22`). Without WebGL2 or tiles, a notice and the vertex table remain (Vitest `permit-zone-map.test.tsx`).
- **Permit form:** code (fixed forever), quadrant in scope, type, number, authority, attestation, GeoJSON polygon (shape-checked in the browser, validated by the server), dates in the organization zone sent as UTC (`permit-pure.test.ts`), official document PDF/JPEG/PNG ≤ 10 MiB. A new version needs `expected_revision`.
- **No delete:** a permit is corrected by a new version; suspension is permanent (REL-03).

## Mid-flow failures

| Failure | Behaviour | Evidence |
|---|---|---|
| Another user changed the permit | 409 `permit_revision_conflict`; the form refreshes and keeps the input | `test_permit_api_116.py::test_reviewed_official_versions_and_suspension_retain_proof_and_reject_stale_revision`; Vitest "suspending needs a reason, sends the revision and keeps the reason on a 409" |
| Document not verified or reused | 409 `permit_document_not_ready`; a document bound to one version cannot back another | P8; `test_release_hardening_343.py::test_document_bound_to_a_version_cannot_back_another_permit_or_version` |
| Wrong file type | rejected as official document | `test_release_hardening_343.py::test_disallowed_content_type_is_rejected_as_official_document` |
| No permission / out of scope | 403 or opaque 404; W44 shows the no-permission state without requesting | `test_permit_api_116.py::test_permit_api_default_denies_and_filters_whole_org_center_quadrant_pairs`; Vitest "a user without permit.manage gets the no-permission state and no request" |
| Map cannot render | notice + vertex table | Vitest "without WebGL2 the notice appears and the table stays" |

## Tests that prove it

| Layer | File | Command | Result 2026-12-07 |
|---|---|---|---|
| Web | `src/releases/permits/w-27.test.tsx` (8), `permit-pure.test.ts` (4), `permit-zone-map.test.tsx` (7), `src/releases/permit-document*.test.ts`, `PermitDocumentPicker.test.tsx` | `cd web && npx vitest run src/operations/reviews src/scheduling src/incidents src/releases` | 28 files, 144/144 pass (shared run) |
| Backend | `test_permit_api_116.py` (9), `test_release_hardening_343.py` (8), `test_releases_b_20.py`, `test_releases_concurrency_116.py` | pytest in `wbflows-api-1`, DB `wbf_b` | 229/229 pass (shared run) |
| Mobile | `release-projections.test.ts` (6), `release-domain.test.ts` (13) | `cd mobile && node --experimental-strip-types --test test/<file>` | 19/19 pass |

## Gaps found in this flow
- **REL-02-G1:** the regulatory profile cannot create a permit or a new version: both need a verified upload, and `POST /field/uploads/` needs `field.upload`, which the regulatory default profile lacks (`backend/organizations/defaults.py:287-294`; P6 → 403). W44 shows the "New permit" action to regulatory anyway. Only the admin can register permits today. Blocks integral test: yes if the script uses demo-regulatory (it can use admin). Production: yes (`docs/web-screens.md:80` gives W44 to REG). Destination: #431 checklist (roles matrix), after the owner answers.
- **REL-02-G2:** the W44 map draws only the 25 permits of the current page (`web/src/releases/permits/PermitsMap.tsx:17-22`), so it is not a map of all permits. Blocks: no / no. Destination: backlog.
- **REL-02-G3:** every courier downloads every permit of the organization (P12: courier-1 gets the Q-MER-08 permit) because the seed's courier scope is organization-wide (see SUP-03-G3). Capture is still checked per task. Blocks: no. Destination: owner question (same as SUP-03).
- **REL-01 note:** permit types cannot be edited or retired; a wrong type stays forever in the W43 list and the permit form. Destination: backlog.

## Questions for the owner
1. Should the regulatory officer register permits (grant `field.upload` to regulatory), or is that an admin task?
