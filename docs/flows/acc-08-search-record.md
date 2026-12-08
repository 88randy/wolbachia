# ACC-08: universal search, Ctrl+K and scan (W3), universal record (W4)

- **Roles:** office profiles with `home.read` (supervisor, coordinator, entomologist, warehouse, admin). Promoter, regulatory and government have no `home.read` and cannot search.
- **Goal:** type or scan a human code anywhere (Ctrl+K palette, top-bar field, area scan panels, `/search`) and land on that record: its own screen when it has one, otherwise its universal history (W4). Results are grouped by type, scoped to what the person may read, voided records marked, and a code of another organization finds nothing.
- **Priority:** P2.
- **Status:** COMPLETO-RECORRIDO for the API calls W3, the palette and W4 make (S1–S17, W4-1–W4-19) with Vitest 69/69 and pytest 39/39. The 12-01 audit finding "Ctrl+K only opens incident, motorcycle and quadrant records" is **fixed**: 17 record types are searchable and 16 had demo rows that resolved (#449). Remaining gaps are small: point hits open W4 instead of the point page, and three profiles cannot search at all (ACC-08-G1, G2).

## Diagram

```mermaid
sequenceDiagram
  actor U as Office user
  participant W as Web (palette Ctrl+K / top bar / area scan / W3 /search)
  participant API as /api/v1
  U->>W: Ctrl+K, type or scan "I-0000" or a label "wbf:1:lot:L-0001"
  W->>W: scannedCode(): a printed label becomes its code
  W->>API: GET /search/?q=<code>&include_voided=false&page=1&page_size=5 (palette) or 25 (W3)
  API-->>W: groups[{type, count, hits[{type,id,code,is_voided}]}] for readable types only
  U->>W: Enter / click a hit
  alt type has its own page (incident, motorcycle, quadrant, shift, lot, supply, location, transfer, discrepancy, permit, release, pcr, center)
    W->>U: /incidents/I-..., /fleet/motorcycles/M-..., ...
  else sampling_point, shipment, sample, bag
    W->>API: GET /records/{type}/{code}/history/?page_size=25[&cursor]
    W->>U: W4 timeline (newest first, cursor paging)
  end
```

## Steps

| # | Screen | Action | Endpoint | Effect | Next | Status · evidence |
|---|---|---|---|---|---|---|
| 1 | any screen | Ctrl+K / Cmd+K opens the palette (`shell/use-command-shortcuts.ts`); typing in the top-bar field moves into it (`use-search-trigger.ts`) | — | palette with navigation, actions and record search | 2 | COMPLETO-AUTO (Vitest `commands.test.tsx` 5/5) |
| 2 | palette | type ≥ 2 characters or scan a label (`shell/CommandRecordSearch.tsx:30-50`, `scan/scanned-code.ts`) | `GET /search/?q&include_voided=false&page=1&page_size=5`, debounced 300 ms | first hit highlighted; Enter opens it | 4 | COMPLETO-RECORRIDO (S1–S17) + Vitest `palette-record-jump.test.tsx` 15/15 (one per type + scanned label) |
| 3 | W3 `/search?q=` | "all results" or direct URL; group filter, include voided, paging (`discovery/use-search-page.ts`, `discovery-query.ts:55-73`) | `GET /search/?q&type&include_voided&page&page_size=25` | grouped counts and hits; voided marked | 4 | COMPLETO-RECORRIDO (S-page, S-void, S-validation) + Vitest `discovery.test.tsx` 11/11 |
| 4 | record | open a hit (`discovery/record-links.ts:10-45`) | the record's own screen, or W4 | — | — | COMPLETO-RECORRIDO for the API side; the 13 own pages are covered by their flows |
| 5 | W4 `/records/$type/$code` | timeline with cursor paging (`discovery-query.ts:76-99`, `RecordHistoryPage.tsx`) | `GET /records/{type}/{code}/history/?page_size=25[&cursor]` | entries newest first: kind, author, reason, refs, params | — | COMPLETO-RECORRIDO (W4-1–W4-19) |
| 6 | area homes | scan panel (`components/kit/AreaScanPanel.tsx`, `scan/use-record-scan.ts`) | same `/search/` call, exact code only | opens the one record with that exact code | 4 | COMPLETO-AUTO (Vitest `ScanField.test.tsx` 8/8, `scan-label.test.ts` 8/8, `gs1.test.ts` 22/22) |

## Replay evidence (isolated stack `wbflows`, 2026-12-07)

Scripts outside git: `scratchpad/replay/a6/home_search.py`, `history.py` (logs `home_search.log`, `history.log`), read-only. Sample codes picked with a read-only ORM query under demo-admin's scope.

- **S1–S17 (demo-admin, exact code):** every type found its record and `/records/{type}/{code}/history/` answered 200: incident `I-000001`, motorcycle `M-DEMO-01`, quadrant `Q-MER-01` (the prefix also returns 16 sampling points), sampling_point `Q-MER-01-B1-P1`, sample `WS-00001`, bag `B-2026W41-0001`, shift `JOR-0001`, lot `L-MER-BAG`, supply `S-MER-BAG`, location `LOC-MER-01`, transfer `T-DEMO-01`, discrepancy `DIF-0001`, permit `PERMIT-MER-01`, release `LIB-0001`, pcr `PCR-2026-0001`, center `C-DEMO-01`. Shipment: no demo row (not replayed).
- **S-page:** `q=I-` → incident count 18; `type=incident&page=2&page_size=2` → `I-000003, I-000004`, only the incident group returned.
- **S-void:** `include_voided=true` → 19 with `I-000013` flagged `is_voided`; default → 18.
- **S-validation:** empty `q` → 400; 51 characters → 400; `type=nope` → 400; `i-0000` (lower case) → 18 hits; `%` → 0 (no wildcard); unknown code → 0.
- **S-foreign:** `q=WBF-C` (centers of organization `wbf-b3-f3b9`) → no hit; `/records/center/WBF-C1/history/` → 404; unknown type → 404 (same answer as a hidden record).
- **S-perm:** warehouse searches only lot, supply, location, transfer, discrepancy, center, and an incident history is 404; entomologist: shipment, sample, bag, lot, supply, location, pcr, center; supervisor: 12 types (no lab types, no permit, no pcr); promoter and regulatory → 403 `permission_denied`.
- **W4 (demo-admin):** `I-000001` 2 entries (`incident.report`, `incident.close`); `I-000011` 4 entries (`field.received`, `incident.report`, `incident.escalate`, `incident.close`); `M-DEMO-01` 10 (`fuel.load` ×9, `service.record`); `Q-MER-01` 1 (`quadrant.version`); `Q-MER-01-B1-P1` 3 (`sampling_point.version`, `ovitrap.placed`, `reading.recorded`); `WS-00001` 4 (`sample.collect`, `sample.receive`, `sample.result` ×2); `B-2026W41-0001` 1 (`bag.receive`). The 10 types added by #449 (shift, lot, supply, location, transfer, discrepancy, permit, release, pcr, center) return an empty W4 history by design: their own pages show it (`backend/discovery/README.md`).
- **W4 paging:** `I-000011` with `page_size=1` → `incident.close`, cursor → `incident.escalate`; entry keys `author, author_name, kind, occurred_at, params, reason, refs, source_id, source_type`; `cursor=garbage` → 400; `page_size=101` → 400.

## Lists, states and validations
- Search is a case-insensitive code **prefix** per readable type, ordered by code; counts include only accessible records (`backend/discovery/selectors.py:63-79`). `q` 1–50 characters, no NUL; `page_size` ≤ 50 (`discovery/serializers.py:10-31`). The web waits for 2 characters (`search-state.ts:4`).
- Voided records are hidden by default and flagged when included (incident, motorcycle, shipment, sample, bag, transfer, pcr have a void rule).
- W3: groups with counts, "View all" keeps its filter, no-results state; W4: newest first, 25 per page, "load more" by cursor.
- Search is rate limited per user (`test_search_is_rate_limited_per_user_with_its_own_scope`).

## Mid-flow failures

| Failure | Behaviour | Evidence |
|---|---|---|
| Record of another organization or hidden type | empty search, 404 history, same as unknown | S-foreign; `test_unknown_and_foreign_code_return_identical_empty_results` |
| Scope narrowed | hits, counts and history follow the current scope | `test_center_and_quadrant_scope_hide_records_from_counts_hits_and_history` |
| Late answer of an older query | ignored: data belongs to the exact debounced query key | `CommandRecordSearch.tsx:47-48` |
| Scanned label of a type the person cannot read | "not found" (no hit) | `scan/use-record-scan.ts` (`ScanProblem`) |
| No network / expired session | query error state; session-expiry dialog (ACC-01) | `session-expiry.test.tsx` |

## Tests that prove it

| Layer | File | Command | Result 2026-12-07 |
|---|---|---|---|
| Web | `src/discovery/discovery.test.tsx`, `src/shell/palette-record-jump.test.tsx`, `src/shell/commands.test.tsx`, `src/scan/ScanField.test.tsx`, `scan-label.test.ts` | `cd web && npx vitest run <paths>` | 11/11, 15/15, 5/5, 8/8, 8/8 pass (`gs1.test.ts` 22/22 too) |
| Backend | `tests/test_core_b_27.py` (16), `tests/test_discovery_sources_449.py` (23) | pytest in `wbflows-api-1`, DB `wbf_a`, `--reuse-db` | all pass (232/232 run) |

## Gaps found in this flow
- **ACC-08-G1:** a sampling-point hit opens W4, not the point page `/quadrants/$code/points/$pointCode`, because a hit does not carry the quadrant code (`web/src/discovery/record-links.ts:24-25`). Shipment, sample and bag have no own page either (by design). Blocks: no / no. Destination: backlog.
- **ACC-08-G2:** promoter, regulatory and government cannot use Ctrl+K record search or W3 at all (no `home.read`; S-perm 403), although regulatory reads permits and releases. Blocks: no / no. Destination: owner question below; backlog.
- **ACC-08-G3:** shipments have no demo rows, so the shipment search and its history with revisions were not replayed (covered by `test_shipment_history_links_revisions_and_void_only_when_visible`). Destination: #431 (seed one shipment).

## Data left on `wbflows`
- None (read-only).

## Questions for the owner
- Should regulatory (permits, releases), promoter (community activities) and government get record search?
