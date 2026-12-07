# Flow ADM-02: catalogs (W63), reaching the phone

- **Roles:** admin (web W63 `/settings/catalogs`, `/settings/catalogs/$slug`); courier phone (catalog snapshot); every capture validated against the snapshot version it was made with.
- **Goal:** the admin adds, edits, orders, deactivates and reactivates catalog items. Nothing is deleted, and "Other (specify)" is fixed and always last. Phones download the active items through an ETag snapshot. A capture made offline with an item deactivated in the meantime is not lost; it goes to review. "Other" always needs its text.
- **Priority:** P1.
- **Status:** COMPLETO-RECORRIDO for the API, phone snapshot and sync outcomes, with W63 Vitest 69/69. Phone-side guards are COMPLETO-AUTO (node tests); on-device rendering is NO VERIFICADO.

## Diagram

```mermaid
sequenceDiagram
  actor A as Admin (W63)
  participant API as /api/v1
  actor P as Phone (courier)
  A->>API: GET /catalogs/, /catalogs/{slug}/items/?search&is_active&ordering
  A->>API: POST /catalogs/{slug}/items/ {code, label_es, label_en, icon, sort, requires_photo}
  P->>API: GET /field/catalog/ (If-None-Match) -> 200 new version | 304
  P->>P: capture with snapshot v1 (offline)
  A->>API: POST /catalogs/{slug}/items/{id}/deactivate/ {version}
  P->>API: sync event (catalog_version = v1, item now inactive)
  API-->>P: in_review ovitrap_catalog_item_deactivated (supervisor decides)
  Note over API: same code with the new snapshot -> rejected ovitrap_catalog_item_unknown
```

## Steps

| # | Screen | Action | Endpoint | Effect | Next | Status · evidence |
|---|---|---|---|---|---|---|
| 1 | W63 | list catalogs and items (usage, protected Other) | `GET /catalogs/`, `/catalogs/{slug}/items/` (`catalogs-query.ts`) | 14 catalogs; usage counts | 2 | COMPLETO-RECORRIDO (K1) |
| 2 | W63 item dialog | add an item | `POST /catalogs/{slug}/items/` | item active, catalog revision +1 | 3 | COMPLETO-RECORRIDO (K3) |
| 3 | phone (background) | download the snapshot | `GET /field/catalog/` (ETag) | new `version` with the item | capture | COMPLETO-RECORRIDO (K2, K4) |
| 4 | W63 | deactivate / reactivate with the catalog version (Undo-safe) | `POST …/items/{id}/deactivate/`, `/activate/` `{version}` | item hidden from new snapshots | 5 | COMPLETO-RECORRIDO (K5, K11) |
| 5 | phone sync | capture made with the old snapshot | `POST /field/sync/` | `in_review` `ovitrap_catalog_item_deactivated` | W30 | COMPLETO-RECORRIDO (K6) |
| 6 | phone | "Other" without text | `POST /field/sync/` | `rejected invalid_payload other_text required_for_other` | — | COMPLETO-RECORRIDO (K8); phone form COMPLETO-AUTO |
| 7 | W63 reorder / edit labels | conditional reorder with the full active set | `POST …/items/reorder/`, `PATCH …/items/{id}/` | revision +1 | — | COMPLETO-AUTO (`CatalogsPage.test.tsx`, `test_catalog_api.py`); not replayed |

## Replay evidence (isolated stack `wbflows`, 2026-12-07)

Script: `scratchpad/replay/b3/adm02.py`. Catalog `ovitrap-finding`; courier `demo-courier-5` (open shift JOR-0275). The other agent's items (`intact`, `standard`) were not touched.

- **K1:** 14 catalogs. `ovitrap-finding` has 10 items, `intact` usage 818, `other` protected.
- **K2:** the phone snapshot version `92e99ff3…` equals the bootstrap `catalog_version`.
- **K3:** create `wbf-b3-838d` ("WBF-b3 hallazgo 838d") → 201, sort 10, catalog version 11. The same code again → 400 `duplicate_code`. Code `other` → 400 `reserved_code`. `demo-supervisor` → 403.
- **K4:** the phone with the old ETag → 200, new version `afa64bfd…`, item present. With the new ETag → 304.
- **K5:** deactivate with a stale catalog version → 409 `catalog_version_conflict`. With the current one → 200 `is_active: false`, `deactivated_by_username: demo-admin`. The next phone snapshot no longer has the item.
- **K6:** a check on OVT-0003 with finding `wbf-b3-838d` and the old snapshot version → `in_review` `ovitrap_catalog_item_deactivated`. The first try got 429 `sync_in_progress` and was resent.
- **K7:** the same code with the new snapshot version (OVT-0029) → `rejected` `ovitrap_catalog_item_unknown`.
- **K8:** finding `other` with no text (OVT-0118) → `rejected invalid_payload {other_text: required_for_other}`.
- **K9:** the inactive list shows `wbf-b3-838d` with `usage_count 0`; the in-review event is not counted (G1).
- **K10:** deactivate the fixed Other → 409 `other_item_cannot_be_deactivated`.
- **K11:** reactivate → `is_active: true`; deactivated again, so it is left inactive.

## Lists, states and validations
- Server search/order on catalogs and items (`code`, labels, `sort`, `created_at`, `usage_count`), strict `is_active` filter, Other always last, stable `id` tie-break (`backend/catalogs/README.md`).
- Limits: 200 active items per catalog (`catalog_item_limit_reached`), `sort` 0..10000, icon token `^[a-z0-9-]+$`, `label_en` may be blank (falls back to `label_es`).
- Activate/deactivate accept an optional `version` for Undo without the ABA race (`test_catalog_availability_concurrency.py`).

## Mid-flow failures

| Failure | Behaviour | Evidence |
|---|---|---|
| Phone offline when the item is deactivated | capture kept; it lands in review on upload | K6 |
| Phone with no snapshot, offline | capture start refused, no empty draft | `capture-catalog-guard.test.ts` "offline with no snapshot…" |
| Catalog change during a severe motorcycle check | the captured result is never silently dropped | `m-04.test.ts` "AC evidence: catalog changes never silently discard a captured severe result" |
| Two admins editing | 409 `catalog_version_conflict`, no state change | K5; `catalog-availability.test.tsx` |
| Organization or user changes while a dialog is open | draft discarded, previous rows hidden | `catalog-session.test.tsx` "a changed organization/user on the same catalog slug discards the ready draft…" (2/2) |

## Tests that prove it

| Layer | File | Command | Result 2026-12-07 |
|---|---|---|---|
| Web | `src/catalogs/CatalogsPage.test.tsx` (30), `catalog-availability` (7), `catalog-domain` (6), `catalog-filters` (5), `catalog-limit` (1), `catalog-outcome` (8), `catalog-schema` (8), `catalog-session` (2), `CatalogStatus` (2) | `cd web && npx vitest run src/catalogs` | 69/69 pass |
| Mobile | `test/capture-catalog-guard.test.ts` (7), `m-08.test.ts` (31), `m-04.test.ts` (19) | `cd mobile && node --experimental-strip-types --test test/<file>` | 57/57 pass |
| Backend | `test_catalog_api.py` (55), `test_catalog_services.py` (30), `test_catalog_availability_concurrency.py` (2), `test_field_snapshots.py` (20) | pytest in `wbflows-api-1`, DB `wbf_b`, `--reuse-db` | all pass |
| E2E | `web/e2e/catalogs.spec.ts` exists; not run here | — | — |

## Gaps found in this flow
- **ADM-02-G1:** `usage_count` / `in_use` ignore events waiting in review that reference the item (K9 shows 0 after K6). The admin sees "not in use" while a review item still depends on the code. Blocks: no (the review item resolves the code from its archived snapshot). Destination: backlog.
- **ADM-02-G2:** the phone label of an item deactivated while a draft holds it is not checked on the device. Blocks: no. Destination: #431 (device check: an open draft with an item that is then deactivated).
- **Data left on `wbflows`:** item `wbf-b3-838d` in `ovitrap-finding` (inactive). An `in_review` check by `demo-courier-5` on OVT-0003 (`ovitrap_catalog_item_deactivated`, pending in W30). Rejected events for OVT-0029 and OVT-0118. The catalog snapshot version changed three times.

## Questions for the owner
- When an item is deactivated while phones still have pending captures with it, should those captures go to review (today) or be accepted with the old label?
