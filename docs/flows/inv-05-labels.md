# INV-05: QR labels print (W19)

- **Roles:** warehouse (W19 for lots, locations and the bag/ovitrap sticker pools); admin (all kinds and the server PDF endpoints).
- **Goal:** after registering a lot (INV-02), the warehouse prints its QR labels; the labels are then scanned in W12 (dispatch) and W13 (reception). Second step of journey R1.
- **Priority:** P1.
- **Status:** PARCIAL. W19 reads and the client-side print pipeline are COMPLETO-RECORRIDO (API) and COMPLETO-AUTO (Vitest); the physical print is NOT VERIFIED. A printed lot label is not recognized by the W12 scan (INV-05-G2). The label lifecycle of #454 is FALTANTE.

## Diagram

```mermaid
sequenceDiagram
  actor W as Warehouse (W19)
  participant WEB as Browser (labels pipeline)
  participant API as API
  W->>WEB: /inventory/labels?kind=lot&code=WBF-L-…
  WEB->>API: GET /lots/?code=… (or /locations/, /bag-labels/unused/, /ovitrap-labels/unplaced/)
  WEB->>WEB: build QR wbf:1:lot:<id> + big code, print sheet (client side, no receipt)
  Note over API: GET /lots/{id}/labels/ (PDF + LabelPrintReceipt) exists but W19 does not call it
  W->>API: later scan in W12: GET /transfers/preparation-stock/?search=<scanned text>
  W->>API: later scan in W13: GET /transfers/{id}/resolve-code/?code=<scanned text>
```

## Steps

| # | Screen | Action | Endpoint | Effect | Next | Status · evidence |
|---|---|---|---|---|---|---|
| 1 | W10 record → W19 | "Imprimir etiqueta" deep link | `/inventory/labels?kind=lot&code=<code>` (`labels/README.md`) | the record is ticked | print | COMPLETO-AUTO (`W19Page.test.tsx`) |
| 2 | W19 | list the kind, exact code | `GET /lots/?page=1&page_size=100&code=` (`inventory/labels/label-query.ts:35-46`) | 1 row `WBF-L-03093F` | print | COMPLETO-RECORRIDO (M5) |
| 3 | W19 | other kinds for the warehouse | `GET /locations/?search=`, `GET /bag-labels/unused/`, `GET /ovitrap-labels/unplaced/` | 7 locations; both pools empty (`{"labels": []}`) | print | COMPLETO-RECORRIDO (L6) |
| 4 | W19 | kinds the warehouse cannot read | `GET /egg-paddles/` | 403 (needs `egg_paddle.reuse`); W19 hides paddle, motorcycle, ovitrap and bag records | — | COMPLETO-RECORRIDO (L6); see INV-05-G3 |
| 5 | W19 panel | format, copies, preview, Print | none (browser `@media print`) | QR `wbf:1:lot:<uuid>` + large code | stick label | COMPLETO-AUTO (`labels.test.tsx`, `plan-labels.test.ts`); physical print NOT VERIFIED (#431) |
| 6 | (server PDF, unused by W19) | print with receipt | `GET /lots/{id}/labels/`, `GET /lots/{id}/label-prints/` | warehouse 403 (no `lot.label`); admin 200 `application/pdf` 43 625 bytes; each print adds a `LabelPrintReceipt` (count 1 → 2 after a reprint, no reason) | — | COMPLETO-RECORRIDO (M6); orphan in the web (INV-05-G1) |
| 7 | W12 scan of the printed lot label | scanner types `wbf:1:lot:<uuid>` | `GET /transfers/preparation-stock/?search=wbf:1:lot:<uuid>` | 0 rows → "No reconocido"; the bare code `WBF-L-03093F` finds the lot | INV-06 | ROTO (T2b vs T2; INV-05-G2) |
| 8 | W13 scan of the same label | resolve against the manifest | `GET /transfers/{id}/resolve-code/?code=wbf:1:lot:<uuid>&expected_revision=2` | `expected` | INV-07 | COMPLETO-RECORRIDO (R2) |

## #454 label lifecycle: what exists

| #454 item | Today | Status |
|---|---|---|
| To-label queue (`?label_state=`), "Por etiquetar" inbox | no filter, no stage | FALTANTE |
| Applied confirmation (first scan after a print) | no `LabelApplication`; W19 prints leave no receipt at all | FALTANTE |
| Reprint reason | server receipts exist (`backend/reporting/models.py`), a reprint adds one with no reason (M6); W19 does not use them | FALTANTE |
| Scan put-away | W12 moves stock by transfer only; the printed QR is not read (step 7) | FALTANTE |
| Count by location | no endpoint; W11 shows stock per location only | FALTANTE |

## Replay evidence (isolated stack `wbflows`, 2026-12-07)

Scripts `scratchpad/replay/a3/r1a.py`, `r1b.py`, `r1c.py`.
- **M5:** warehouse `GET /lots/?code=WBF-L-03093F` → 1 row (id, code, status `available`).
- **L6:** `/locations/?search=LOC-MER` 7 rows; `/bag-labels/unused/` and `/ovitrap-labels/unplaced/` → 200 empty; `/egg-paddles/` → 403.
- **M6:** warehouse `GET /lots/{id}/labels/` → 403. Admin → 200 PDF; `label-prints` count 1, then 2 after a second GET.
- **T2 / T2b:** preparation stock search by code → 1 row; by the QR text → 0 rows.
- **R2:** `resolve-code` with the code → `expected`; with the QR text → `expected`; with `WBF-UNKNOWN-1` → `unknown`.

## Lists, states and validations
- Search and paging on the server (lots, bags, ovitraps, locations); page size 100 (bags 20). Copies 1–50, at most 300 labels per job (`labels/label-formats.ts`). The id is never printed as visible text.
- Formats (50×25, 62×29 mm rolls, letter sheet) are an [ASSUMPTION] until the client's printer is known (`labels/README.md`).

## Mid-flow failures

| Failure | Behaviour | Evidence |
|---|---|---|
| Kind not permitted | the kind is not offered | `W19Page.test.tsx`; step 4 |
| Read error | list shows the error, print disabled | `W19Page.test.tsx` |
| Print preferences storage fails | ignored, defaults used | `labels/README.md`, `labels.test.tsx` |

## Tests that prove it

| Layer | File | Command | Result 2026-12-07 |
|---|---|---|---|
| Web | `src/inventory/labels/W19Page.test.tsx` (11), `src/labels/*.test.ts(x)` (28), `src/scan/*` (38) | `cd web && npx vitest run src/inventory/labels src/labels src/scan` | 77/77 pass (part of 237/237) |
| Backend | `test_reporting_labels.py`, `test_label_pdf.py`, `test_bag_labels.py` | pytest in `wbflows-api-1`, DB `wbf_a` | 279/279 pass (shared run of 13 files, listed in INV-06) |

## Gaps found in this flow
- **INV-05-G1:** W19 prints in the browser and leaves no trace; the server PDF endpoints that write `LabelPrintReceipt` (`backend/reporting/views.py:70-115`) have no web caller and need `lot.label`, which the warehouse role lacks (M6: 403). Blocks integral test: no. Blocks production: no. Destination: #454 (receipts are the base of the label state).
- **INV-05-G2:** a lot label printed by W19 (`wbf:1:lot:<uuid>`, `web/src/labels/label-kinds.ts:21`) is "No reconocido" in the W12 scan. `scannedCode` only strips code-form labels (`web/src/scan/scanned-code.ts:4-6`) and the server search compares text with lot codes (T2b: 0 rows). W13 resolves it (R2). Blocks integral test: yes for R1 "dispatch by scan" (workaround: pick from the list or type the code). Blocks production: yes. Destination: #454 (scan put-away) as a checklist item: "W12 resolves id-form lot labels".
- **INV-05-G3:** the design gives W19 "five label types" to the warehouse, but the role can only read lots, locations and the two sticker pools (`backend/organizations/defaults.py:276`; step 4). Blocks: no / no. Destination: owner question.
- **INV-05-G4:** the whole #454 lifecycle (table above). Destination: #454.
- **Phone (NO VERIFICADO, #431):** reading a printed lot QR with the phone camera (P8 scanner).

## Data left on `wbflows`
- Two `LabelPrintReceipt` rows for `WBF-L-03093F` (by `demo-admin`).

## Questions for the owner
1. Which label kinds must the warehouse print (paddles, motorcycles, ovitraps, bags), or is W19 split by role on purpose?
2. Should every W19 print go through the server PDF (with receipt), as #454 assumes?
