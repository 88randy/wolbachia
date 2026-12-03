# Official exports (W57)

`GET /api/v1/export/` requires authenticated current `export.run` authority. The
organization comes from the session membership; an organization selector is never
accepted. Each returned row stays inside one complete effective center/quadrant
grant. An actor without the action receives 403; a valid action with no permitted
rows returns the empty file.

Query parameters:

| Parameter | Contract |
| --- | --- |
| `dataset` | Required: `releases`, `readings` or `lab_results` |
| `file_format` | `csv` (default) or `xlsx` |
| `date_from`, `date_to` | Required inclusive organization-local dates |
| `recipient_institution` | Optional exact transfer recipient; omitted/blank leaves RFC cells empty |
| `purpose` | Optional authorization purpose (currently `uieb_shipment`); omitted/blank leaves RFC cells empty |
| `include_voided` | Boolean, default false; affects readings and laboratory results |

Up to 10,000 rows (after authorization, effective-source and blind-visibility filtering) the
response is the file itself, `Cache-Control: no-store`, no retained artifact. One more row returns
`202 {job_id, status_url}` and runs the same export as an `ExportJob` (decisions 212, 213). A job
above 50,000 rows fails with the coded field error `too_many_rows` (`max_rows`).

## Large exports (jobs)

- `GET /api/v1/export-jobs/{id}/` returns `status` (`queued`, `running`, `ready`, `failed`,
  `expired`), `error_code`, `row_count` and `expires_at`; `GET .../download/` returns the file.
- Only the requester sees a job; another user or organization gets 404. Run and every download
  re-check the current `export.run` scope: a revoked permission is 403 and a job that never ran
  fails with `export_requester_unauthorized`.
- Artifacts are private, kept 24 h, then expire (`409 export_expired`); a new request
  regenerates them. `409 export_not_ready` while queued/running, `409 export_failed` after a
  failure (retry = repeat the request). An identical live request returns the same job.
- The RFC omission note, voided/in-review exclusion and blind-QA filters are the synchronous
  ones: the job calls the same `build_export`.

## Effective facts and explicit voids

Readings use `effective_effects(..., "event")`: accepted ingest or an exact
payload-matching review effect receipt, excluding voided sources by default.
Original `in_review` status can remain after authorized acceptance; its receipt
proves the applied effect. An unapplied review source never qualifies, including
when `include_voided=true`.

Laboratory results require the same effective reading source and exclude counts
with a `void_fact` by default. `blind_visible_counts(actor, ...)` applies before
ordering and the limit for every request, including requests for voided history.
The export action grants no bypass of the actor's blind-QA boundary.

With `include_voided=true`, readings and laboratory results add a boolean `voided`
column before `operator_rfc` and `note`. It marks an annulled count or reading
source. The normal file omits the column. The release dataset's existing selection
is unchanged by this option.

## Disclosure boundary

The first phase selects bounded candidate IDs and prepares eligible encrypted RFC
values through KMS without holding database row locks. The cache exists only for
this request. Personnel and transfer authorization reads are batched rather than
queried once per output row.

The final phase acquires the existing waiting numeric-read boundary (actor before
Organization). It reselects those same candidate IDs using current scope,
effective-source, void and blind predicates, so newly arriving rows cannot expand
the request. Counts or readings annulled during preparation disappear by default;
an explicit history request gets their current boolean void state.

Current transfer grants and the protected person's ID/fingerprint are checked
again. A revoked grant, changed protected value or value that was not prepared
produces an empty RFC cell and `note=rfc_not_authorized`. Finalization never calls
KMS. `rfc_rows_released` counts actual nonempty delivered RFC cells.

RFC preparation and delivery require a grant for the same recipient, purpose,
`rfc` field and exact center/quadrant pair, within its live unrevoked interval.
A null quadrant authorizes only a null-quadrant context. A missing or internally
mismatched purpose gives the existing blank cell and `rfc_not_authorized` note.
The HTTP choice field derives from the authorization model, so an unregistered
purpose is a coded 400 validation error; no additional purpose is invented.

Exactly the returned laboratory count IDs are published through
`publish_numeric_access_batch` with `NumericPublication("export.run", "result")`.
Their durable `LabNumericDisclosure` facts and `ExportLog` commit together. Adding
recount permission later therefore cannot make an exposed actor blind again.
Private RFC values and file bytes are never stored in either receipt.

## Verification

`backend/tests/test_official_exports_121.py` protects:

- Explicit validated opt-in; CSV/XLSX omit voided and unapplied readings normally,
  and include only allowed voided facts with the boolean column.
- Voided counts stay hidden normally; blind-hidden counts stay hidden with either
  flag, and hidden values create no numeric disclosure.
- Missing action, another organization and empty center authority expose no rows.
- Delivered numeric values remain exposure evidence after a later recount grant.
- Deterministic changes during synthetic KMS decryption: scope/blind permission,
  source/count void, transfer withdrawal and protected-person fingerprint changes
  are rechecked before publication. KMS runs outside SQL transactions.

The fixture RFC is synthetic and protected with the existing `FakeKms`; no real
personal data, network KMS, private artifacts or additional dependency is used.

`backend/tests/test_official_export_purpose_120.py` protects optional/default
purpose wiring, exact matching, omission/mismatch, revocation/expiry, absent
protected values and null-versus-exact quadrant scope. The #121 KMS regressions
also prove current grant revalidation at delivery with the explicit purpose.
