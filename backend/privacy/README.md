# Transfer eligibility for UIEB shipment projections (#118)

This is the minimal B-24 owner needed by shipment source reads. It adds no RFC
value storage, public API, ARCO policy, retention process or legal calendar. The
full privacy workspace remains #120. Protected RFC storage belongs to #100;
an authorization does not create a personal value or prove legal compliance.

`create_transfer_authorization(actor, TransferAuthorizationInput)` records an
explicit recipient, the fixed `uieb_shipment` purpose and `rfc` field, a real
Center/optional exact Quadrant, a caller-supplied validity interval and reference.
`revoke_transfer_authorization(actor, id, reason)` appends a permanent withdrawal
with the shared normalized 10-visible/1000-stored reason limits. Both require
`transfer_authorization.manage` at that exact pair and use the existing identity
then Organization transaction arbiter. No permission, duration or grant is seeded.

`can_transfer_rfc(actor, recipient_institution, contexts)` rechecks current
`shipment.rfc_transfer` authority with one paired binding over the complete real
vector, then an active non-revoked exact recipient/purpose/field authorization for
every actual context. A null quadrant is an exact context, never a wildcard.
Absent, expired, future, revoked or out-of-scope facts deny. B-25 export/download
must invoke this selector again at the time of disclosure and still require a
real protected RFC source; storing a prior eligibility result is insufficient.

Immutable tenant/parent SQL guards protect both facts. The new app has no effect
on existing sync event registration, original ingest status or source clocks.
`tests/test_shipment_privacy_118.py` owns absence/revocation, recipient/time/vector
eligibility, permission loss and management relation/reason validation. Database
tests and SQL guards require PostgreSQL; collection alone does not qualify them.

## Official exports (W57, #121)

`GET /api/v1/export/` uses current paired `export.run` authority. Readings require
an effective source; counts also require the exporting actor's blind-QA visibility.
Voided readings/counts are excluded unless `include_voided=true`, which adds an
explicit boolean `voided` column. That option never admits unapplied review facts
or blind-hidden counts. CSV and XLSX use the same bounded selection.

RFC decryption runs outside SQL locks. Finalization reselects only the original
candidate IDs under the current actor/Organization boundary and rechecks transfer
grants and the protected person's identity/fingerprint before using the ephemeral
RFC cache. Changed scope, voids or blind eligibility can remove candidate rows;
changed grants or protected values leave the RFC blank. Returned numeric counts
are recorded as `LabNumericDisclosure(surface="result")` in the same transaction
as `ExportLog`, so later recount permission cannot erase prior exposure. Only
nonempty delivered RFC cells contribute to `rfc_rows_released`.

The optional export `purpose` is drawn from the authorization model's choices
(currently `uieb_shipment`). An omitted/blank or mismatched purpose leaves RFC
empty with `rfc_not_authorized`; a matching purpose still requires the exact
recipient, fields, live interval, no revocation and exact center/quadrant pair.
A null grant quadrant is not a wildcard. Both preparation and final delivery
recheck these facts. Unknown HTTP choice values return coded validation errors.

Above 10,000 rows the same request answers `202 {job_id, status_url}` and `export_jobs.py` runs
it as a Celery `ExportJob` (private 24 h artifact, requester only, authority re-checked at run and
at every download; decisions 212 and 213). Tests: `tests/test_export_jobs_121.py`.

Contract, two-phase boundary and criterion-to-test map:
[`docs/official-exports.md`](../../docs/official-exports.md).

## Public disclosure policy (#439)

W69-W71 share organization-wide masks before any institutional center/quadrant
filter. Effective releases are joined to their genuine effective FieldEvent;
readings use `effective_effects(..., "event")`. Voided and unapplied sources
never contribute. Current first-pass laboratory revisions and W53 aggregates
define positivity, excluding index-excluded readings, voided counts and, by
default, unresolved independent requests. Public reads never establish a numeric
disclosure receipt for a person.

`PORTAL_MIN_CELL` defaults to 10 (integer >=2); `PORTAL_SUPPRESSION_POLICY_VERSION`
defaults to `portal.suppression.v1`; `PORTAL_EXCLUDE_OPEN_BLIND_COUNTS` defaults
to true. **[ASSUMPTION]** Distinct release tasks represent release contributors;
distinct ovitraps represent reading/positivity contributors. Premises are not
modeled. These are configurable engineering safeguards, not proof of legal
anonymization. Responses include the policy version and configured values.

Nonempty cells below the threshold are null with `suppressed: true`.
Complementary suppression hides a second nonempty cell whenever only one is
hidden in a week or quadrant margin. A coverage total is withheld if any child
week is hidden; organization totals are withheld if any child is hidden. Source
cutoffs are withheld with hidden release cells as well. Empty datasets have
no suppressed cell; an uncounted denominator yields null positivity with
`suppressed: false`, never an invented zero percent. All routes reuse the same
mask, including scoped API-key reads; a narrower key cannot undo suppression.

## Institutional reads (#440)

`GET /api/v1/institution/<indicator>/` consumes W66 keys through its own DRF
bearer authenticator, with no session/cookie fallback. The key's organization,
center and optional quadrant filter every aggregate through `PortalScope`;
the organization-wide disclosure mask remains authoritative. All six existing
indicators share their public payload contracts and responses are private,
`no-store`. Each request rechecks revocation, validity, endpoint and UTC daily
quota, with `Retry-After` for quota exhaustion.

**[ASSUMPTION]** `INSTITUTION_ALLOW_DISABLED_PORTAL` defaults to true, preserving
institutional reads when the public portal is disabled or the organization is
inactive; false requires both public activation checks. No indicator or
write capability is added. W71 API request/response examples and errors are
documented in [institution-api.md](../../docs/institution-api.md).

Every call appends exactly one `used`/`refused` `ApiKeyEvent`. A valid or
recognized key retains its real tenant; an unknown/malformed/missing credential
has no truthful key or tenant, so only anonymous `refused` events may have both
references null and no author. This necessary extension goes beyond the
issue's assumed kind-only migration; checks and a same-tenant insert guard
prevent fake associations. Tokens and digests never enter the audit detail or
application logs. Metadata migration 0004 uses local lock timeout 2s and
NOT VALID checks; 0005 validates separately without holding the metadata lock.
Reversal refuses retained access facts. Tests cover scope, refusals, audit
consistency, secret nondisclosure and the shared suppression boundary.
