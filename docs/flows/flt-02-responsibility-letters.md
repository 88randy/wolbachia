# Flow FLT-02: responsibility letters (W21 tab "Responsibility letters")

- **Roles:**
  - issue and void: admin (`motorcycle.manage`);
  - read: supervisor and admin (`motorcycle.read`); couriers also hold `motorcycle.read` and can read the list with their phone token (FLT-02-G5);
  - coordinator and warehouse: 403.
- **Goal:** record that a courier received a motorcycle under a signed responsibility letter (who, which motorcycle, date, signed document), see the letters per motorcycle in W21 and void one registered by mistake.
- **Priority:** P3.
- **Status:** FALTANTE. The W21 tab lists letters and voids them (COMPLETO-RECORRIDO by API + Vitest), but no screen can issue a letter: create exists only in the API (G1). The signed document cannot be attached or downloaded (G2), and the API accepts any member, future dates and duplicates (G3). No backend test covers letters (G4).

## Diagram

```mermaid
sequenceDiagram
  actor A as Admin (W21)
  participant API as API
  actor S as Supervisor (W21, read)
  Note over A: no form: create is API-only (G1)
  A->>API: POST /motorcycles/{id}/responsibility-letters/ {courier, issued_at, document_reference?, notes?}
  API-->>A: 201 / 404 unknown courier or motorcycle / 400 required
  S->>API: GET /motorcycles/{id}/responsibility-letters/?page&page_size&ordering&include_voided
  A->>API: POST /motorcycles/{id}/responsibility-letters/{letter}/void/ {reason_code, reason}
  API-->>A: 200 voided / 400 void_reason_too_short / 409 already_voided
```

## Steps

| # | Screen | Action | Endpoint | Effect | Next | Status · evidence |
|---|---|---|---|---|---|---|
| 1 | (none) | issue a letter: courier, date, signed document, notes | `POST /motorcycles/{id}/responsibility-letters/` (`backend/fleet/views.py:117-126`) | immutable letter | 2 | FALTANTE in web (G1); API COMPLETO-RECORRIDO (C1–C11) |
| 2 | W21 `/fleet/motorcycles/<code>` tab "Responsibility letters" (`FleetHistory.tsx`) | list, page, sort by date, "Include voided" | `GET …/responsibility-letters/` (`web/src/fleet/fleet-history-query.ts:60-63`) | columns issued at, courier, document reference (`fleet-history-columns.tsx:64-79`); note `fleet.letter.scope` | 3 | COMPLETO-RECORRIDO (L1–L4) + Vitest "responsibility consumes the actual accepted page with its own URL and provenance" |
| 3 | W21 row action "Void" (`FleetHistoryVoidDialog.tsx`) | reason from the catalog, text for "Other" | `POST …/responsibility-letters/{id}/void/` (`FleetHistoryVoidDialog.tsx:19-31`) | row struck through, hidden by default | — | COMPLETO-RECORRIDO (V1–V3) + Vitest actions 11/11 |
| 4 | (none) | open or download the signed letter | none | `document_reference` is an opaque UUID, shown as text "download not established" | — | FALTANTE (G2) |

## Replay evidence (isolated stack `wbflows`, 2026-12-07)

Scripts `scratchpad/replay/a8/flt02.py`, `flt02_cleanup.py` (outside git). Courier UUIDs read with a read-only ORM lookup; every write through the API.

- **M0:** `demo-admin` registers motorcycle `WBF-A8-MD3E` in C-DEMO-01 → 201 (used only for this flow).
- **C1:** letter for `demo-courier-2`, `issued_at` 2026-12-07, notes → 201, `document_reference: null`, `created_by_name` returned.
- **C2:** letter for `demo-courier-3` with a random `document_reference` UUID → 201 (the reference is not checked against any upload).
- **C3–C6 (no domain checks):** the same courier and day again → 201; `issued_at` 2030-01-01 → 201; `demo-warehouse` as "courier" → 201; `demo-government` as "courier" → 201.
- **C7–C11:** unknown user → 404; missing `issued_at` → 400 `required`; extra field `departure_condition` → **201, silently ignored**; notes of 1001 characters → 400 `max_length`; unknown motorcycle → 404.
- **L1–L2:** list → 7 letters, newest `issued_at` first; `ordering=issued_at` and `-created_at` work; `ordering=courier` is ignored (default order, no 400); `page_size=1&page=2` → 1 row.
- **V1–V3:** void with "Other" and "x" → 400 `void_reason_too_short` (min 10); with a real reason → 200 (`voided_at`, `void_reason_code: other`); again → 409 `already_voided`.
- **L3–L4:** default list 6, `include_voided=true` 7.
- **P (access):** `demo-supervisor` and `demo-supervisor-2` list 200 (6), create 403; coordinator and warehouse list 403, create 403. `demo-courier-2` with a phone token lists **all 6 letters** of the motorcycle, including those of other people and their notes (G5). The phone bootstrap has no letters key: the courier app does not use them.
- **Cleanup:** motorcycle `WBF-A8-MD3E` voided afterwards ("WBF A8 replay finished: test motorcycle"); its letters stay listed (7 with voided).

## Lists, states and validations
- **List:** server paging (W21 page size), ordering `issued_at` / `created_at`, `include_voided` (only on the two nested histories, decision 148); no filters in this tab. Voided rows show the reason and the author through `voidInfoOf`.
- **Write rules (API):** `courier` must be an active member of the organization, any profile (`backend/fleet/services.py:131-150`); `issued_at` a date, no range check; `document_reference` an optional UUID without a foreign key (`backend/fleet/models.py:60-71`); notes ≤ 1000. The write serializer is a model serializer, not a strict payload, so unknown fields pass (`backend/fleet/serializers.py:83-89`).
- **States:** issued → voided (terminal). Letters are insert-only; the motorcycle lock orders writes.
- **What the tab says:** `fleet.letter.scope` states that departure/return conditions and shift signatures are not part of this history (`packages/i18n/src/locales/en/fleet.ts:3-4`).

## Mid-flow failures

| Failure | Behaviour | Evidence |
|---|---|---|
| Two admins void the same letter | second gets 409 `already_voided`, dialog refreshes the record | V3; Vitest "void success or concurrent already_voided refreshes the record" |
| Admin loses `motorcycle.manage` | void control hidden; the API returns 403 | Vitest "read permission does not expose void or unblock controls" |
| Session lost during void | shared session guard; no replay of an unknown write (`web/src/fleet/README.md:56-66`) | Vitest `fleet-session.test.tsx` (FLT-01) |

## Tests that prove it

| Layer | File | Command | Result 2026-12-07 |
|---|---|---|---|
| Web | `src/fleet/W21Page.test.tsx` (20, incl. the responsibility tab), `src/fleet/fleet-actions.test.tsx` (11, void) | `cd web && npx vitest run src/fleet/W21Page.test.tsx src/fleet/fleet-actions.test.tsx` | 31/31 pass (part of a 52/52 run) |
| Backend | none for letters. `test_fleet_b_05.py` covers services, fuel and clearance; `test_openapi_contract.py:150` only lists the route | pytest in `wbflows-api-1`, DB `wbf_a`, `--reuse-db` | `test_fleet_b_05.py` 12/12 pass (none touches letters; part of a 124/124 run of 6 files) |

## Gaps found in this flow
- **FLT-02-G1:** no web form to issue a letter. W21 reads and voids only (`web/src/fleet/FleetHistory.tsx:76-95`; `web/src/fleet/README.md:75` "Responsibility letters and fuel are read-only here"). Blocks integral test: yes if the script issues a letter (only possible by API). Production: yes if the client needs letters before field work. Destination: backlog until the owner answers Q1; then a new issue with G2.
- **FLT-02-G2:** the signed document cannot be stored or opened. `document_reference` is a bare UUID with no link to an upload (`backend/fleet/models.py:70`); any random UUID is accepted (C2); the web shows it as text "Document reference (download not established)" (`packages/i18n/src/locales/en/fleet.ts:15`). Blocks integral test: no. Production: yes if the paper letter must be kept in the system. Destination: same as G1.
- **FLT-02-G3:** no domain validation on create: any active member can be the "courier" (warehouse, government: C5, C6), future dates (C4) and duplicates (C3) pass, and unknown fields are ignored (C9) (`backend/fleet/services.py:131-150`, `backend/fleet/serializers.py:83-89`). Blocks: no / no (admin-only writes). Destination: backlog (fold into the G1 issue).
- **FLT-02-G4:** no backend test covers letter create, list scope or void; the void path is shared with services (`test_fleet_b_05.py::test_history_guards_and_catalog_void_preserve_dependents` uses a service record). Blocks: no / no. Destination: #431 (checklist: letter API tests, or fold into the G1 issue).
- **FLT-02-G5:** couriers hold `motorcycle.read` (needed for the fleet catalog), so a courier token reads every letter of a motorcycle in scope, including other people's names and notes (P). Blocks integral test: no. Production: minor privacy exposure. Destination: #431 (security checklist: least privilege for courier reads of fleet histories).
- **FLT-02-G6:** the coordinator cannot read letters (403), same as FLT-01-G3. Destination: see FLT-01.

## Questions for the owner
1. Are responsibility letters required before a courier takes a motorcycle, or only a record kept by the admin?
2. Must the signed letter (scan or photo) be stored and downloadable, and who may see it?
3. Should a letter record departure and return condition, or only courier, motorcycle and date?
4. Should the courier see their own letters on the phone?

## Data left on `wbflows`
- Motorcycle `WBF-A8-MD3E` (C-DEMO-01, plate A8-D3E): voided after the replay.
- Seven letters on it: six active (courier-2 ×3 incl. one dated 2030-01-01, warehouse, government, one with an ignored extra field) and one voided (courier-3, random document reference, reason "WBF A8 replay: letter registered by mistake").
