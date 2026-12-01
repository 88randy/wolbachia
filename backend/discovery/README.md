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

Egg counts use the `bag` record type and the existing `Bag.code`, matching the web
route `/lab/bags/<code>`. Attempts and counts have no human codes of their own.
Bag visibility reuses `lab.access.scoped_bags` with `egg_count.read`; count and
count-void rows reuse `lab.selectors.result_rows`, including independent-QA
blindness before timeline pagination. History retains receipts, every visible
count, its actual `LabResultVoid` and the Bag source event's void provenance.
Numeric history delivery uses the existing waiting read transaction and records
only the delivered page's disclosures through `publish_history_batch`.

No new domain model, permission, migration, dependency or index is needed.
See [API conventions](../../docs/api-conventions.md#home-universal-search-and-record-history-123-b-27).
