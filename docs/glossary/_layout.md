# Glossary: domain terms and their English names

One English name per domain term across backend, mobile and web. Spanish appears only in user-facing text (`packages/i18n`) and when talking with the client. Code, API routes, DB fields, events and logs use the **English name** below.

## Manual egg annotation (W35)

| Spanish | English name in code | Notes |
| --- | --- | --- |
<!-- docs-index:rows manual-egg-annotation-w35 -->

## PCR tests at external laboratories

| Spanish | English name in code | Notes |
| --- | --- | --- |
<!-- docs-index:rows pcr-tests-at-external-laboratories -->

## UIEB shipment and transfer eligibility (#118)

| Spanish | English name in code | Notes |
| --- | --- | --- |
<!-- docs-index:rows uieb-shipment-and-transfer-eligibility-118 -->

## Private evidence (#102)

| Spanish | English name in code | API / field form | Notes |
| --- | --- | --- | --- |
<!-- docs-index:rows private-evidence-102 -->

Rules:

- Add a row here **before** introducing a new domain term in code. If a term is missing, open an issue or add it in the PR that needs it, and flag it for review.
- Do not invent synonyms (`bike`, `worker`, `egg paper`, `batch`...). If you find one in code or docs, fix it or open an issue.
- Names are singular in code (`Quadrant`, `sampling_point`) and plural kebab-case in API routes (`/sampling-points/`), as in `docs/api-conventions.md`.

## Server labels

| Spanish | English name in code | Notes |
| --- | --- | --- |
<!-- docs-index:rows server-labels -->

## Field work

| Spanish | English name in code | API / field form | Notes |
| --- | --- | --- | --- |
<!-- docs-index:rows field-work -->


## Notifications (#150)

| Spanish | English name in code | API / field form | Notes |
| --- | --- | --- | --- |
<!-- docs-index:rows notifications-150 -->

## Configuration

| Spanish | English name in code | API / field form | Notes |
| --- | --- | --- | --- |
<!-- docs-index:rows configuration -->


## Release

| Spanish | English name in code | API / field form | Notes |
| --- | --- | --- | --- |
<!-- docs-index:rows release -->

## Inventory and money-like control

Inventory foundation (#105) retains these distinct facts: `SupplyTypeVersion`
(supply master revision), `BiologicalProtocolVersion` (named ranges/shelf life and
reading windows), `LocationVersion` (storage master revision), `LotVersion` (lot
draft/detail revision), `LotAdmission` (authored opening custody), `Piece` (immutable
inventory identity), `StockOperation`/`StockMovement` (source and signed ledger leg),
`ConditionReading` (both clocks and evaluated protocol), `ConditionBreach` (owned
hold), `ConditionIncidentLink` (once-only incident linkage) and
`AutomaticIncidentOrigin` (explicit system source). A piece is not implicitly an
Ovitrap/client UUID. Stock is a physical quantity, never financial valuation.

| Spanish | English name in code | API / field form | Notes |
| --- | --- | --- | --- |
<!-- docs-index:rows inventory-and-money-like-control -->

## People

| Spanish | English name in code | API / field form | Notes |
| --- | --- | --- | --- |
<!-- docs-index:rows people -->

## Fleet

| Spanish | English name in code | API / field form | Notes |
| --- | --- | --- | --- |
<!-- docs-index:rows fleet -->

## Records and corrections

| Spanish | English name in code | API / field form | Notes |
| --- | --- | --- | --- |
<!-- docs-index:rows records-and-corrections -->

| Spanish | English name in code | API / field form | Notes |
| --- | --- | --- | --- |
<!-- docs-index:rows records-and-corrections-2 -->

## Sync

| Spanish | English name in code | API / field form | Notes |
| --- | --- | --- | --- |
<!-- docs-index:rows sync -->

## Devices and sessions

| Spanish | English name in code | API / field form | Notes |
| --- | --- | --- | --- |
<!-- docs-index:rows devices-and-sessions -->

## Resolved conflicts (2026-11-03)

- `Bike`/`BikeCheck`/`bike-check-item` → `Motorcycle`/`MotorcycleCheck`/`motorcycle-check-item` (#3, #8).
- `Trap`/`TrapReading`/`trap.*` → `Ovitrap`/`OvitrapReading`/`ovitrap.*` (#5, #9, #14).
- "worker", "field worker", "field user", "delivery worker" → `courier`; profile slug `courier` (#2, #9, #13, #14, decision 4).
- "egg paper" → `egg paddle` (#21). "epidemiological week" → `epi week` (#38, CLAUDE.md).
- `/mobile-releases/` → `/app-versions/` (`docs/web-api-needs.md`).


## Ovitrap provenance (#111)

| Term | English code | Meaning |
| --- | --- | --- |
<!-- docs-index:rows ovitrap-provenance-111 -->


## Scheduling and risk (B-12)

| Spanish | English name in code | API / field form | Notes |
| --- | --- | --- | --- |
<!-- docs-index:rows scheduling-and-risk-b-12 -->

## Offline day work (#135)

| Spanish | English name in code | API / field form | Notes |
| --- | --- | --- | --- |
<!-- docs-index:rows offline-day-work-135 -->

## Scoped incidents (#104)

| Spanish | English name in code | API / field form | Notes |
| --- | --- | --- | --- |
<!-- docs-index:rows scoped-incidents-104 -->

## Append-only review decisions (#113)

| Spanish | English name in code | API / field form | Notes |
| --- | --- | --- | --- |
<!-- docs-index:rows append-only-review-decisions-113 -->

## Geography decisions (#126)

| Spanish | English name in code | API / field form | Notes |
| --- | --- | --- | --- |
<!-- docs-index:rows geography-decisions-126 -->

## Signed facility custody (#106)

| Spanish | English name in code | API / field form | Notes |
| --- | --- | --- | --- |
<!-- docs-index:rows signed-facility-custody-106 -->

## Laboratory first-pass results (#114)

| Spanish | English name in code | API / field form | Notes |
| --- | --- | --- | --- |
<!-- docs-index:rows laboratory-first-pass-results-114 -->

## Courier custody additions (#107)

SupplyAssignment: explicit courier custodian/dated immutable plan, not a Location.
OriginReleaseProof: genuine origin eligibility and reservation manifest, not receipt.
SupplyReceipt: signed actual credited custody; zero differs from missing receipt.
ReceiptDraft: retained owner-bound phone observation of original release lines;
local signing and server credit/review are distinct facts.
SupplyUse / SupplyShrinkage: explicit source/line deltas in the original declared unit.
ReturnDeclaration: uncredited courier statement. ReturnAcceptance: separately signed
warehouse custody transfer to the real destination. ReconciliationVersion: immutable
R-U-T-S frame, with separate Q-R delivery variance. SupplyDiscrepancy: one retained
case per reconciliation; SupplyDiscrepancyDecision explains one exact frame without
inventing stock. InventoryIntent: concrete immutable HTTP evidence declaration,
before operational execution. LotWriteOff: numeric loss from available Location
custody. BagDisposition: whole real Bag disposal preserving Lab/source/QA history.
CourierTransitPolicyVersion: named authored evidence-review procedure, not a seeded
scientific recipe or a storage certification. Material unavailable: actual disposed
material cannot support another physical act even when its audit can be corrected.

#357 adds `WriteOffVoid`: an immutable correction of one actual write-off execution,
with reason and author. `SupplyDiscrepancy` remains distinct from facility-transfer
`Discrepancy`; its `SD-0001` human code identifies the real courier reconciliation case.

#406: `Piece` and `SupplyDiscrepancy` carry a `code` (`P-0001`, `SD-0001`), sequential per
organization from `organizations.codes` (kinds `piece`, `supply_discrepancy`), unique per
organization and never reused. A piece's UUID stays its QR/API identity; the UI shows the code.
The old `SD-<32 hex>` form is not accepted any more (the web always resolved it through the
list by code). The transfer-line `piece_code` is the EggPaddle label, a different thing.

## Training and evaluations (#101)

| Spanish | English name | Meaning |
| --- | --- | --- |
<!-- docs-index:rows training-and-evaluations-101 -->

## Independent observations and physical paddle reuse (#115)

RecountClaim: an authenticated counter's append-only second/third role claim for
one actual RecountRequest and first-result frame. RecountAttempt: a genuine new
independent observation, separate from the immutable first-pass population.
RecountResolution: a reasoned selection of an exact first/second/third candidate,
never an averaged or edited first value. LabQAPolicyVersion: the single authored
tolerance/method configuration, with no inferred scientific verification.
Numeric disclosure: a minimal actor/first-attempt publication receipt; no copied
value and no certification of knowledge outside the system.
EggPaddle: a forward proven physical identity for one actual inventory Piece.
PaddleBagBinding: immutable Bag/Reading/source and issued-unit proof for one
physical cycle. PaddleReuse: an authored verified-treatment fact retaining its
current negative QA/material/rule frame. PaddleStockReturn: a concrete exactly-once
same-Piece/lot/unit recovery backed by a genuine consumed debit and cycle; it never
reverses SupplyUse or invents a facility transfer.
