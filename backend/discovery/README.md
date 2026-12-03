# Discovery

Read-only home, code search and record history. `sources.py` registers exact
record types, their existing domain permission and their canonical visible rows.
`selectors.py` applies visibility before filtering, counts and pagination.
`timeline.py` merges bounded `RowSource` windows using a stable cursor.

Laboratory samples use `lab.samples.selectors.sample_rows`: one grant must cover
both the retained sample context and its actual Reading, Lot or Release context.
`lab_timeline.py` retains collection, reception, every result attempt (including
invalid/disputed attempts) and the source event's real void provenance. Result
attempts have no independent human code; they belong to the sample's history.
Discovery does not change the laboratory prevalence selectors.

Egg counts use the `bag` record type and the existing `Bag.code`. Attempts and
counts have no human codes of their own.
Bag visibility reuses `lab.access.scoped_bags` with `egg_count.read`; count and
count-void rows reuse `lab.selectors.result_rows`, including independent-QA
blindness before timeline pagination. History retains receipts authorized by the
existing `bag.receive` reception selector, every visible count and rejection,
their actual `LabResultVoid` facts and the Bag source event's void provenance.
Authorization and human-code resolution precede any writer arbitration. Only a
delivered page containing numeric facts enters the existing waiting read
transaction through `publish_history_batch`, which revalidates identity, scope
and independent-QA blindness and records that page's disclosures.

Web search, filters and record links support both Lab types with shared es-MX/en
labels. Neither type currently has a dedicated web detail route; links open its
universal record history.

#449 adds the code jump for every type with a web record page (shift, lot,
supply, location, transfer, discrepancy, permit, release, pcr, center). Each source
reuses its domain's read selector; `timeline.sources_for` gives them an empty
history (their record pages show their own).

Every source receives the code filter (prefix search or one exact code) and applies it to its
base rows before any visibility check that runs in Python (the whole-shift vector), so a search
never resolves records it cannot return. A transfer is voided exactly when
`transfer_lifecycle(...) == "voided"` (`inventory.transfers.presentation.transfer_voided`).
Releases and permits have no void state: a stored release refuses its void
(`release_void_blocked`) and a permit suspension is a state of a valid permit.

No new domain model, permission, migration, dependency or index is needed.
See [API conventions](../../docs/api-conventions.md#home-universal-search-and-record-history-123-b-27).
