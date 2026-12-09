# Independent observations and physical paddle reuse (#115)

This package extends the existing LabCommand, RecountRequest, daily draw and
history owners. It does not create a parallel first-count population, sampler,
uploader, ledger, FieldEvent or authentication lifecycle.

Independent observations retain their real first/request/result/claim frame and
authenticated second or third counter. The exact strict tolerance comparison is
pure; published tolerances and named currently verified methods supply its inputs.
An unavailable independent person, scientific procedure or physical source stays
unavailable. Existing first-pass observations and saved command responses remain
immutable.

Forward physical identity and Bag cycles require actual inventory Piece/debit
proof. Recovery uses the concrete PaddleStockReturn source, never a reversed
SupplyUse, fabricated return acceptance or arbitrary positive movement. Actual
material, QA, scoped authority and verified evidence gate every new physical act.

The full adopted contract is issue115. Read ../README.md, the project engineering
rules and docs/api-conventions.md before changing this owner. PostgreSQL guards,
stock effects and races require fresh CI; pure/collection checks do not execute SQL
or certify an operational biological procedure.

The four adopted decisions are forward typed physical identity/stock return,
immutable per-actor numeric disclosure, distinct independent observations plus a
reasoned exact choice, and late-QA material unavailability. Configuration defaults
to tolerances10/10 only; methods and their new capabilities are never verified by
default. See docs/api-conventions.md for the closed wire and legacy external
assessment. All physical evidence follows verified-unbound B04 then atomic typed
LabCommand binding, not another prepare/idempotency lifecycle.

## Who is blind (#431, decision 215 in `docs/decisions.md`)

`blind_visible_counts` hides a count only from the user who holds an open recount assignment for
it: a `RecountClaim` of that user on a request without resolution or supersession, who did not
author, complete or get disclosed the count. Holding `recount.create` alone hides nothing. W35
(`GET /egg-counts/`) and W53 (`GET /dashboards/entomology/`) return `hidden_by_qa_count` (the
counts of the same filtered list or selected week this reader may not see, 0 for everybody not
drawn). A count is voided or replaced by its author, or by a holder of `egg_count.void_any`
(403 otherwise, `lab.access.authorize_result_void`). Tests: `tests/test_lab_blind_and_void_431.py`.

Publication paths (official `lab_results` export, legacy comparison, annotation export) call
`publishable_counts` instead: the same rule, and in addition no count whose request is still open is
published to a reader holding `recount.create` over its Bag, drawn or not (decision 222).
