# Signed transfers and discrepancies (W12–W14, #152)

Routes: `/inventory/transfers[/:code]` and
`/inventory/discrepancies[/:code]`. Human codes resolve through the scoped exact
`?code=` collection before a UUID detail request. Lists use DataTable/FilterBar
and server paging, ordering and filters. No export or HTTP void endpoint exists;
source lifecycle is projected separately from the retained operational phase (#337).

## Contract boundary

The generated B-09 client supports preparation, dispatch, receipt and discrepancy
closure. W12 prepares real transfers at `/inventory/transfers/new` using only
`transfer.create` choices: `/transfers/preparation-locations/` and
`/transfers/preparation-stock/`. Search and 25-row pagination stay on the server;
no location/lot directory permission or full-catalog lookup is required. Choices
retain the exact lot, optional piece, unit version and advisory availability after
active reservations. Dispatch remains the atomic authority for current stock,
expiry, reservations and safety.

Combobox searches are debounced; changing either endpoint or the search starts
stock paging at page 1. An absent page is a read error, not an authorization
denial, and preserves the selected endpoints. An empty search result names the
search separately from a location with no stock.

W13 starts with zero received observations, separately displays expected manifest
quantities and accepts USB-scanner/keyboard labels through
`/transfers/{id}/resolve-code/` with the current revision. A real lot or paddle
label resolves only inside the authorized manifest; ambiguous matches require an
explicit human piece/unit choice. Unknown and foreign labels remain identical
uncredited `unidentified_extra` observations. No new QR grammar is defined.
Generic pieces without a physical code use their stable lot ordinal for explicit
selection; internal UUIDs are never shown. Pinned names, codes and units also
label the signed history without unrelated directory reads.

Enter captures the code and quantity and clears the input synchronously. The input stays
enabled and focused: labels read while one resolves queue (`new/scan-queue.ts`, shared
with W12), one request each, resolved in reading order. A failed code reports and the
next one still resolves; an open ambiguous choice holds the queue until it is chosen or
cancelled; a label whose revision or context moved on is dropped without a request.
Leaving the screen aborts and clears the queue, and context/revision changes reject late
results.

Retained source review/void facts are shown alongside the operational phase;
a source without operational effects does not invent a transfer cancellation.
No HTTP transfer void action or client-authoritative custody state is added.
The operational status remains visible alongside a separate record review/void
badge; retained void reasons include the translated reason code and free text.

W12 is scan-first (#405). The "Escanea piezas o lotes" bar (the shared `ScanField`: USB or
Bluetooth wedge, camera, or typing plus Enter) adds lot and piece lines; "Elegir de la lista" is
the Combobox fallback over the same endpoints. No new endpoint: a code is looked up with
`GET /transfers/preparation-stock/?search=<code>` (the server lists only stock at the origin),
and only an exact lot or piece code counts (case-insensitive; printed `wbf:1:<kind>:<code>`
labels are reduced to their code, id-form labels are not resolved and read as unknown).

- Enter captures and clears the input synchronously. Codes resolve one at a time in reading
  order through `scan-queue.ts` (one request each); a failed code reports and the next one still
  resolves; leaving the screen or changing the route aborts and clears the queue.
- Unknown or not-at-origin: one neutral "No reconocido". Several matches (a lot of pieces):
  explicit choice of the exact piece or unit. A repeated choice is not added twice.
- A choice with blockers or without availability is listed in red with its translated reason and
  blocks the submit (as in the design); a lot starts at its full available quantity, a piece at 1.
- The origin is fixed (read-only) when the authorization offers exactly one place to send
  from; otherwise it is a Combobox. Assumption: the API lists no center per place, so the
  authorized places stand for the operator's context.
- Limits: only the first server page (100) of a code search is read; the results are ordered by
  lot code, so an exact code sorts before the longer codes that contain it.

Signatures are uploaded PNG/JPEG images rather than a drawing canvas. B-04
authorization, same-buffer authenticated PUT and finalization happen **without a
parent context**. Only a server-verified upload enables an action. The transaction
binds proof to its real new TransferEvent; a prepared-event attachment would be
rejected. Signatures and missing-line photos are separate uploads. The history
displays retained manifest quantities, hash and verified evidence references;
it does not download private image bytes.

## Invariants and recovery

- Decimal quantities use scaled BigInt arithmetic, never floating-point stock.
  Each piece is counted once; missing quantities require verified per-line photos.
- The first dispatch/receipt body is cloned and frozen with its `command_id`.
  Only an explicit retry resends it. Reauthentication never replays a POST.
  A confirmed 400/409 can explicitly refresh authorization/current state and
  release the draft for correction. Unknown delivery remains frozen for retry.
- Preparation also retains its exact original folio and body in the existing
  user/organization inventory memory. A context change masks an uncertain command
  until a fresh action-scoped read proves its complete route vector; only an
  explicit retry can submit it again. Action revocation retires that memory.
- Discrepancy close has **no client command UUID**: backend replay uses its
  discrepancy/revision/body digest. Each outcome covers its complete saved line.
  Recovery/return require new signature/photo proof; extras reference an actual
  separate signed correction receipt. Only backend-owned holds are displayed.
- Query acceptance uses the inventory context fence plus session identity,
  authorization and active center. Every observer and command must own its exact
  current route, including a transient old router outlet. Drafts remain in
  user/organization/code memory across reauthentication and scope/center changes,
  hidden until the fresh current read authorizes restoration. A settled action
  revocation or fresh denied/absent record retires them; user/org/code changes reset them.
  Center selection isolates observers; these APIs have no center filter. Lists
  remain the whole backend-authorized transfer vector. Null quadrant warehouse
  locations are valid; complete paired authorization stays on the backend.
- Upload completion requires the original session/context and mounted uploader,
  then calls the **current** callback. It cannot overwrite scans captured while
  bytes were pending or restore an outcome whose uploader was removed.
  Reception edits synchronously update one canonical draft before publishing
  React state, so same-batch proof/scan callbacks cannot replace each other.
  Resolution signatures use a functional update of the current receiving outcome.
- Committed deep links display saved received/missing facts, without creating an
  empty reception form. Write feedback distinguishes draft scans from server
  receipts, returns scanner focus, and renders safe backend blockers.

## Criterion → test

| Criterion / invariant                                                                                  | Owning proof                                             |
| ------------------------------------------------------------------------------------------------------ | -------------------------------------------------------- |
| Transfer-only paginated preparation, exact piece/unit/decimal and stale route/scope isolation          | `new/transfer-draft.test.ts`, `new/preparation.test.tsx` |
| Physical label resolution, explicit ambiguity, opaque unknowns, revision/scope fence and scanner focus | `physical-scan.test.tsx`                                 |
| Verified signature/photo, same-file retry and pending/stale proof rejection                            | `transfer-evidence.test.ts`                              |
| Exact quantities, missing coverage, duplicate pieces and uncredited unknown scans                      | `transfer-reception.test.ts`                             |
| Same-batch signature, photo and scan preservation                                                      | `reception-draft.test.ts`                                |
| Lost receipt retry UUID/body, 401 no replay, 409 draft retention/blockers                              | `transfer-session.test.tsx`                              |
| Empty/changed scope, permitted draft restoration/denial retirement, opaque codes and committed detail  | `transfer-session.test.tsx`, `discrepancy.test.tsx`      |
| A transient old outlet cannot read/write the new route                                                 | `transfer-route-scope.test.ts`                           |
| Four resolution outcomes, complete quantity partition and exact close retry                            | `discrepancy-resolution.test.ts`, `discrepancy.test.tsx` |
| Upload/CSRF/organization wiring and committed scan focus                                               | `e2e/w-10.spec.ts` journey                               |
| Keyboard/modal focus, axe, contrast, es-MX/en, light/dark, 320px and +30% text                         | Four combinations in `e2e/w-10.spec.ts`                  |

Run focused Vitest from `web` with
`node ../node_modules/vitest/vitest.mjs run --maxWorkers=1 --pool=threads --silent=false src/inventory/transfers`.
Run only this browser spec locally:
`npm.cmd run e2e -w @wolbachia/web -- w-10.spec.ts --workers=1`.
Frontend synthetic APIs prove client wiring, not PostgreSQL custody transactions
or operational signature authenticity. Those belong to backend #106 and CI.
