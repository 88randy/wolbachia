# Flow LAB-06: UIEB shipment (W38), Annex VI preview, RFC column

- **Roles:** entomologist (W38 `/lab/shipments`, `shipment.read`), regulatory (named in the W38 spec, `docs/web-screens.md:74`), admin. Writes need `shipment.create` / `shipment.void`, and the RFC needs `shipment.rfc_transfer` plus a live data-transfer authorization (W59).
- **Goal:** the lab freezes a set of bags, readings, Wolbachia samples or lots at a cutoff into a UIEB shipment and previews the official Annex VI. The RFC column stays empty unless the transfer to that institution is authorized.
- **Priority:** P2.
- **Status:** FALTANTE. Only the read side exists: the W38 list (an empty list on the demo) and its API are COMPLETO-RECORRIDO. There is no web create or void and no Annex VI preview. Nobody can hold the write codes, so the API create returns 403 for every profile. The RFC can never show: no profile holds `shipment.rfc_transfer`, and the RFC is not stored (#100). The domain service itself is COMPLETO-AUTO (backend tests with a test-only grant).

## Diagram

```mermaid
sequenceDiagram
  actor E as Entomologist (W38)
  participant API as API
  participant P as privacy (W59 transfer authorization)
  E->>API: GET /uieb-shipments/?page&page_size&center&code&include_voided
  API->>P: can_transfer_rfc(actor, recipient, contexts) per row
  API-->>E: rows (rfc "" + rfc_transfer_not_authorized when not allowed)
  Note over E,API: Missing: create (POST /uieb-shipments/) and void have no screen;<br/>shipment.create / shipment.void are held by no profile (403)
  Note over E: Missing: Annex VI preview / download (no renderer, "B25 owns rendering")
```

## Steps

| # | Screen | Action | Endpoint | Effect | Next | Status · evidence |
|---|---|---|---|---|---|---|
| 1 | W38 `/lab/shipments` (`web/src/lab/W38Page.tsx`, `LabListScreen`) | list, filter center and code, show voided | `GET /uieb-shipments/` (`web/src/lab/lab-lists.ts:102-113`) | rows with RFC column and current/superseded badge (`use-lab-list-columns.tsx:54-70`) | detail | COMPLETO-RECORRIDO (U2: 200, count 0); UI NO VERIFICADO (no Vitest for W38) |
| 2 | W38 quick view | open a row | detail from the list row (`use-lab-details.tsx:70`) | RFC or "omitted" | — | NO VERIFICADO (no rows on the demo) |
| 3 | (none) | create a shipment from selected sources and a cutoff | `POST /uieb-shipments/` (`backend/lab/shipments/views.py:94-104`) | frozen snapshot + hash | preview | FALTANTE: no web call (`lab-lists.ts` has only GET); API 403 for entomologist, admin and regulatory (U1) |
| 4 | (none) | Annex VI preview / download | none | — | — | FALTANTE: no renderer in backend or web (`backend/lab/shipments/README.md:7-9` "B25 owns rendering") |
| 5 | (none) | void with reason | `POST /uieb-shipments/{id}/void/` | `void` row, list hides it | — | FALTANTE in the web; API 403 (U4) |
| 6 | (server) | RFC column | `privacy/selectors.py:17-41` `can_transfer_rfc` | RFC blank with `rfc_transfer_not_authorized` | — | COMPLETO-AUTO (`test_shipment_privacy_118.py`); live never true (G3) |

## Replay evidence (isolated stack `wbflows`, 2026-12-07)

Script `scratchpad/replay/b5/lab06.py` and `explore.py`, web sessions.

- **E0 (access):** `GET /uieb-shipments/` → 200 count 0 for `demo-entomologist-2` and `demo-admin`. 403 for `demo-regulatory`, warehouse, coordinator, supervisor and promoter.
- **U1:** `POST /uieb-shipments/ {source_ids:[a sample], cutoff, recipient_institution:"WBF-B5 UIEB test"}` → 403 `permission_denied` as entomologist-2, admin and regulatory.
- **U2:** list with `code`, `include_voided=true`, `ordering=-created_at` → 200 count 0. `ordering=rfc` → 400 `invalid_choice`.
- **U3/U4:** retrieve an unknown id → 404. Void an unknown id as admin → 403 (the permission check runs first).
- **No new profile:** the brief allowed a `wbf-b5-` profile only if the API permits it. It does not: an admin cannot grant a code they do not hold (`PUT` with `shipment.create` → 403, proven in [peo-05-roles-matrix.md](peo-05-roles-matrix.md) R5b). No profile was created.

## Lists, states and validations
- **W38 list:** server paging (25), filters center (lookup) and exact code, "show voided" toggle (`lab-lists.ts:47-50`), active center sent when set. No sortable columns. `Cache-Control: private, no-store` on every response (`views.py:61-74`).
- **Write rules (API, read in code and proven by tests):** 1–200 `source_ids`, aware `cutoff`, optional recipient, `supersedes_id` needs a correction `reason`; void reason ≥ 10 visible characters even when the global minimum is lower (`test_lab_shipments_b_22.py::test_shipment_void_still_requires_ten_visible_characters_when_global_minimum_is_lower`).
- **States:** current, superseded (a source void or a later lot version flags it; the original snapshot is never rewritten), voided.

## Mid-flow failures

| Failure | Behaviour | Evidence |
|---|---|---|
| Source voided after the shipment | old projection `is_superseded`, snapshot and clocks unchanged | `test_lab_shipments_b_22.py::test_bag_source_void_flags_shipment_without_rewriting_original_clocks_or_snapshot` |
| Transfer authorization revoked or expired | RFC goes blank on the next read | `test_shipment_privacy_118.py::test_transfer_absence_revocation_and_action_loss_fail_closed` |
| Foreign center or quadrant | 404 / hidden, before count and paging | `test_lab_shipments_b_22.py::test_request_http_default_deny_and_org_center_quadrant_concealment` |
| Session expired on W38 | shared session guard of `LabListScreen` | NO VERIFICADO (no W38 test) |

## Tests that prove it

| Layer | File | Command | Result 2026-12-07 |
|---|---|---|---|
| Web | none for `W38Page.tsx` | — | no test (G4) |
| Backend | `test_lab_shipments_b_22.py` (12), `test_shipment_privacy_118.py` (3), `test_lab_shipment_samples_118.py` (7) | pytest in `wbflows-api-1`, DB `wbf_b`, `--reuse-db` | 22/22 pass (part of a 161/161 run, 5 min 21 s) |

The backend tests grant `shipment.create` to a test profile (`test_lab_shipments_b_22.py:41-51`), so they prove the service, not a reachable flow.

## Gaps found in this flow
- **LAB-06-G1:** no profile can create or void a shipment. `shipment.create|void` are in no default profile, the admin included (`backend/organizations/defaults.py:124,240` give only `shipment.read`), and an admin cannot grant them (PEO-05-G2). Blocks integral test: yes (no shipment can exist). Production: yes. Destination: #431 (same checklist item as PEO-05-G2: decide the owning profile and seed the codes).
- **LAB-06-G2:** W38 is list-only. There is no create form (pick sources and cutoff), no void action and no Annex VI preview or download. `lab-lists.ts:102-113` is the only shipment call, and no backend code renders Annex VI (`backend/lab/shipments/README.md:7-9`). Blocks integral test: yes for the W38 step. Production: yes (UIEB shipments are a regulatory deliverable). Destination: new issue (real new scope: create + Annex VI document), after the owner question below.
- **LAB-06-G3:** the RFC can never appear. `can_transfer_rfc` needs `shipment.rfc_transfer` (`backend/privacy/selectors.py:12,23-26`), which no default profile holds. The RFC itself is not stored ("protected RFC storage belongs to #100", README:13-15). Blocks integral test: no (blank is the safe default). Production: yes if UIEB requires the RFC. Destination: #120 (transfer authorization) as a checklist item.
- **LAB-06-G4:** regulatory cannot open W38 (403, E0), but the spec lists ENT and REG (`docs/web-screens.md:74`). Blocks: no. Destination: #431 (seed decision together with G1).
- **LAB-06-G5:** W38 has no Vitest test. Blocks: no. Destination: #431 (hardening pass).

## Questions for the owner
- Who prepares UIEB shipments: the entomologist, regulatory or the admin? That profile gets `shipment.create|void`.
- Is Annex VI a fixed official format (PDF with set fields) that we must reproduce? Do you have the current edition?
- Must the RFC appear on the shipment? If yes, who registers the RFC and the transfer authorization (W59)?

## Data left on `wbflows`
- None. Every write attempt was refused (403).
