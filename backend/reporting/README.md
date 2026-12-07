# Server label PDFs (#121, B-25 partial delivery)

Five current domain identities print through `GET /{resource}/{id}/labels/`:
`lots`, `ovitraps`, `bags`, `release-devices`, `wolbachia-samples`. Ovitraps use
their existing physical `client_uuid`; the other four use their existing UUID.
No identity or human code is minted here. The legacy ovitrap mint/pool is unchanged.
Unplaced registry rows are not yet domain ovitraps with a real work scope, so
pre-placement registry printing remains outside this slice.

Each endpoint intersects its existing read action and its independent label action
on the real retained domain context. Samples retain the source-aware selector.
Missing actions return 403; unknown, foreign or unscoped subjects return 404.
Only Admin receives the five new label permissions by once-only default seeding.

Query: `format=pdf`, `quantity=1..200` (default 1), `paper=label|letter` (default
label). Rendering uses canonical ASCII QR values and separate human codes, sanitized
organization branding and its configured phone. Bag labels retain only paddle
presence/Yes-No observations, never field egg counts or personal details.
Errors retain the shared coded JSON envelope even when PDF was requested.
Only the identity (QR + human code) is mandatory: other text is cut with an ellipsis or
omitted, unsupported glyphs become `?` (never in the human code: `409
label_identity_unsupported_glyph`), a phone is whole or omitted, and an identity that cannot fit is `409
label_identity_too_large` with `blocked_by`. The label is drawn once as a PDF form and
repeated, so cost does not grow with the QR per copy. Requests use the `labels` throttle
scope. Label copy (es-MX, an [ASSUMPTION]) lives in `reporting/copy.py`.

Rendering takes no SQL locks or storage/network I/O. Before dispatch, the current
actor is pinned in User -> Device -> Session -> Pair order, followed by the
Organization configuration arbiter, using waiting locks. Current authorization
is repeated before inserting the immutable LabelPrintReceipt. A revocation that
commits during rendering denies the PDF and creates no receipt. A receipt proves
PDF generation, not successful physical printing. Every reprint creates a new
receipt with quantity, actual dimensions, template and byte hash. SQL refuses
updates, deletes and truncation; the author must have a same-organization membership.

`GET /{resource}/{id}/label-prints/` returns page-number history under the same
current read and label authorization. Losing access also hides prior receipts.
Responses are private/no-store; label bytes are generated synchronously and never
published as storage objects, URLs or bearer grants.

The identity layout uses the exact five W19 sizes and minimum 7 pt text, with
QR, human code, branding/phone and Bag boolean observations. It does not reproduce
the illustrated Bag handwriting grid or richer lot/device/sample metadata.
Those mappings and physical printer qualification remain in #121; see the
[audit and remaining scope](../../docs/reports-exports-labels.md).

## Label lifecycle (#454)

`label_state.py` derives `unlabeled`/`printed`/`reprinted`/`applied` from receipts and the immutable
`LabelApplication` (first scan after the latest receipt, `POST /labels/applications/`). A reprint
needs a `label-reprint-reason` catalog code (`other` needs text), stored on the receipt. Contract:
[`docs/api-conventions.md`](../../docs/api-conventions.md#label-lifecycle-scan-put-away-and-count-by-location-454).
Printing and scanning share the waiting Organization lock, so each sees the other's receipts.

Remaining B-25 scope: regulatory CSV/PDF renderers, 10,000-row async jobs, private
expiring artifacts/download grants, notifications, E-Ov2/Annex VI legal editions
and frozen revised export history. Existing legacy regulatory exports require
privacy/QA reconciliation before extension. Production storage, SMTP and signing
remain owner-deferred.
