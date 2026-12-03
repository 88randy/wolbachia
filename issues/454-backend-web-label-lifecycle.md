# #454 [Backend/Web] Label lifecycle: to-label queue, applied confirmation, reprint reason, scan put-away and count by location

Mirror of https://github.com/88randy/wolbachia/issues/454

## 1) Context

The owner asked (2026-12-02) how the warehouse stays ordered and mapped at scale (for example 200,000 items), and how to tell which items already have a printed QR and which do not.

What exists today:
- **Print receipts.** Server label PDFs (#121) cover lots, ovitraps, bags, release devices and Wolbachia samples. Every print creates an immutable `LabelPrintReceipt` (`backend/reporting/models.py`) with author, quantity, template and byte hash. `GET /{resource}/{id}/label-prints/` returns the history.
  - A receipt proves that the PDF was generated. It does not prove that the label was printed or stuck on the item.
  - A reprint keeps the same code.
- **Locations.** Locations (`LOC-…`) have labels in W19.
- **Related issues:**
  - #423 single label pipeline (W19 through the backend endpoints);
  - #372 bag label pool (pre-printed bag labels bound later);
  - #405 scan-first transfer preparation in W12.

**Gaps:**
- no list of records that still need a label;
- no "label applied" state;
- labeling is not part of reception;
- reprints carry no reason;
- no scan-driven put-away or count by location.

## 2) Objective

Every physical item or handling unit in the warehouse has one label tied to an existing record. The system shows which records are not labeled yet, and which are printed but not confirmed. Put-away and counts work by scanning a location, then its contents.

**Owner rule:** a QR never exists without its record. The only exception is the bag label pool (#372), which binds at first scan.

## 3) Scope / Out of scope

**In scope**
- **Label state per labeled record**, derived and not stored as a flag where possible:
  - `unlabeled`: no print receipt;
  - `printed`: a receipt exists, but no confirming scan;
  - `applied`: the first scan of that code after a print;
  - `reprinted`: a new receipt, with a required reason.
- **"Por etiquetar" stage and inbox rows** on the inventory home (#445 pattern), with a list filter `?label_state=`.
- **Label at reception.** Receiving a lot (W10) offers "Imprimir etiquetas" in the same flow, with the quantity defaulting to the handling units received. A confirmation scan marks the label applied.
- **Reprint reason.** A required reason from a catalog ("dañada", "ilegible", "perdida", "Otro (especificar)"), stored on the receipt.
- **Scan put-away.** In the transfer/put-away flow, scan the location, then the lot or unit. This creates the existing stock movement to that location.
- **Count by location.** Scan a location, then each unit found. The system compares the result with the expected stock at that location, and every difference opens a discrepancy (W14).
- **Mobile parity**, only where the courier app already scans supplies (#332). Read-only for this issue.

**Out of scope**
- **Per-piece labels for consumables.** Labels go on the handling unit: lot, box or pack.
- **Supplier barcodes.** They are not stored as identities.
- **Printer qualification and hardware (#121), and the bag label pool (#372).**
- **Production storage of label artifacts.** Labels stay generated on request.

## 4) Data model

- `LabelPrintReceipt` gains `reason` (nullable; required when an earlier receipt exists for the same resource) and `reason_text` (required for "Otro"). Additive migration, immutable model unchanged otherwise.
- New immutable `LabelApplication` (`OrgScopedModel`): `resource_type`, `resource_id`, `code`, `receipt` (FK to the receipt it confirms), `scanned_by`, `device_time`, `server_received_at`. It records the first scan after a receipt. **[ASSUMPTION]:** this is a new event table, not a field on the receipt, because receipts are immutable.
- Label state is computed in a selector from receipts and applications. No mutable status column.
- Count by location reuses the existing discrepancy model (W14). **[ASSUMPTION]:** to verify whether a cycle-count session model is needed, or a scan batch with an idempotent client UUID is enough (offline-first rule).

## 5) Contract (API/interfaces)

- **List filter:** `GET /api/v1/lots/?label_state=unlabeled|printed|applied`, and the same for the other labeled resources that list in the web.
- **Print with reason:** `GET /{resource}/{id}/labels/?…&reason=<code>&reason_text=…`. A missing reason on a reprint returns `400` with `code: label_reprint_reason_required`.
- **Confirm a label:** `POST /api/v1/labels/applications/` with body `{client_uuid, code, device_time}`. It resolves the code to the record and is idempotent by `client_uuid`. Responses:
  - `404` for an unknown or foreign code;
  - `409 label_not_printed` when there is no receipt.
- **Scan put-away:** `POST /api/v1/inventory/putaway/` with body `{client_uuid, location_code, unit_codes[]}`. It creates the stock movements, or returns `code + params` per rejected unit.
- **Count by location:** `POST /api/v1/inventory/location-counts/` with body `{client_uuid, location_code, scanned_codes[]}`. It returns expected, found, missing and unexpected, and opens a discrepancy for each difference.
- Every response uses `code + params`. Regenerate the api-client.

## 6) Behaviour

- **Reception:** after a lot is received, the footer offers "Imprimir etiquetas (N)". After the print, the screen asks to scan one label to confirm, and the lot moves to `printed` until that scan.
- **Inventory home:** a "Por etiquetar" stage counts `unlabeled + printed` records, and the inbox lists them with the actions "Imprimir" and "Confirmar".
- **Reprint:** the dialog shows the earlier prints (who and when) and requires a reason.
- **Put-away:** the scan field takes the location first, then the units. Each unit gives a toast with its result, and errors stay inline with the next step.
- **Count by location:** the screen splits units into found, missing and unexpected, then asks the user to "Cerrar conteo", which creates the discrepancies.

## 7) Edge cases and errors

- **Same code scanned twice:** the application is idempotent. Only the first scan after the latest receipt counts.
- **Label of another organization or an unknown code:** `404`, the same as the search.
- **Scan before print:** `409 label_not_printed`.
- **Voided record:** printing is blocked, with a disabled control, the reason and who can unblock it.
- **Unit already at the scanned location (put-away):** no new movement.
- **Count with an unsynced offline scan batch:** the server revalidates it against the current stock when the batch arrives.
- **Concurrent counts of the same location:** use the global lock order rule, with try-lock and `429` (CLAUDE.md lessons).

## 8) Acceptance criteria

1. The inventory home shows "Por etiquetar" with an exact count and a link to the filtered list. Tests cover organization isolation and permissions.
2. Receiving a lot offers printing in the same flow. A confirming scan moves it to `applied`.
3. A reprint without a reason is refused. With a reason, it is stored and shown in the print history.
4. Scan put-away moves stock to the scanned location. It is idempotent by `client_uuid`.
5. A count by location opens one discrepancy per difference. It is deterministic under concurrent counts, with a regression test using barriers.
6. The web screens use the UI kit, with screenshots at 1440 and 1024 in light and dark. The API returns `code + params` only, and the api-client is regenerated.

## Notes

- Raised by the owner on 2026-12-02 during the UX homologation milestone. Planned after the milestone (#448–#453).
- Related: #121, #423, #372, #405, #332, #445.
- **[ASSUMPTION] to confirm in planning:**
  - which resources get label state first: lots and locations first, then devices and samples;
  - whether the courier app confirms labels or only the web and warehouse do.
