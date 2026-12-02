# Institutional aggregate API (W66 / W71, #440)

An administrator issues a W66 key at `/settings/api-keys`. Its full token is
shown once. Keep it outside source code and request logs. Institution clients
send it in the authorization header; browser sessions and cookies confer no
institutional access.

```http
GET /api/v1/institution/coverage/
Authorization: Bearer <key-shown-once-by-W66>
```

`GET /api/v1/institution/<indicator>/` accepts these existing indicators:

| Indicator                                                                 | Response payload                                               |
| ------------------------------------------------------------------------- | -------------------------------------------------------------- |
| `releases_total`, `quadrants_covered`, `readings_total`, `egg_positivity` | `cutoff`, `values`, `suppressed`, `suppression_policy_version` |
| `releases_by_week`                                                        | `cutoff`, `unit`, `rows`, `suppression_policy_version`         |
| `coverage`                                                                | `cutoff`, `areas`, `suppression_policy_version`                |

The key fixes the organization, center and optional quadrant. An
`X-Organization` header or query parameter cannot widen them. A quadrant that
does not belong to the key's center produces empty data. The endpoint must be
in the key's allowed list. No row-level records, personal data or writes are
available.

Responses share the [public disclosure policy](portal-privacy.md). The canonical
organization-wide suppression mask is computed before narrowing to the key's
scope, so combining keys cannot uncover a complementary-suppressed cell.
`null` with `suppressed: true` means withheld, never zero. An empty positivity
denominator is `null` with `suppressed: false`. Cutoffs are also withheld when
they would describe suppressed release cells. Every response is private and
`no-store`.

Example summary when the observation has fewer contributors than the configured
threshold:

```json
{
  "cutoff": null,
  "values": { "releases_total": null },
  "suppressed": { "releases_total": true },
  "suppression_policy_version": "portal.suppression.v1:k10:openqa1"
}
```

Example coverage cell:

```json
{
  "area_code": "Q-SYNTHETIC",
  "geometry": {
    "type": "Polygon",
    "coordinates": [
      [
        [0, 0],
        [1, 0],
        [1, 1],
        [0, 1],
        [0, 0]
      ]
    ]
  },
  "releases": null,
  "suppressed": true
}
```

## Refusals and daily quota

Errors contain machine codes only: `{"code":"invalid_key","detail":"invalid_key"}`.

| HTTP status | Code                   | Meaning                                                                                          |
| ----------- | ---------------------- | ------------------------------------------------------------------------------------------------ |
| 401         | `invalid_key`          | Missing/malformed token, unknown prefix or wrong secret; the response does not distinguish them. |
| 401         | `revoked_key`          | Permanently revoked key.                                                                         |
| 401         | `key_not_valid_now`    | Before its start or at/after its expiry.                                                         |
| 401         | `portal_disabled`      | Optional activation policy refuses this organization.                                            |
| 403         | `endpoint_not_allowed` | Indicator absent from the key's allowed list.                                                    |
| 429         | `rate_limited`         | Daily key quota exhausted; `Retry-After` is seconds until the next UTC day.                      |

401 responses carry `WWW-Authenticate: Bearer`. The daily counter is shared
across a key's allowed indicators and moves only after format, secret,
revocation, validity, endpoint and activation checks pass. Each request
rechecks current validity and revocation; successful authentication is not
cached. The existing atomic cache increment arbitrates the quota.

**[ASSUMPTION]** `INSTITUTION_ALLOW_DISABLED_PORTAL` defaults to `true`: keys
serve independently of public portal activation, including an inactive
organization. Setting it to `false` additionally requires an active organization
and enabled public portal. The proposed route above is adopted as the minimal
institution API; it does not create a new indicator.

## Access audit and migration

Each call records one `ApiKeyEvent` of kind `used` or `refused`. `detail` contains
only the known indicator and, for a refusal, its code. Known keys retain their
real organization/key references. Structured application logs contain only the
public key prefix, indicator, outcome and code, never the token, secret or
digest. Authentication never attributes an institution's request to the user
who issued its key.

The issue assumed a pre-existing kind check and a known key for every call;
neither is true for an unknown credential. The minimal necessary schema
extension therefore allows null key/organization only for an anonymous
`refused` event with no author. Database checks and an insert guard reject
fake or mismatched tenant references. These security-audit rows identify no
organization and are not exposed by tenant API-key lists. No fake key or
organization is created.

Migration `0004` performs metadata changes only: drops the two `NOT NULL`
attributes, adds `NOT VALID` checks and an insert guard, with a two-second local
lock timeout. `0005` validates existing rows outside that transaction. The
existing update/delete guards remain. Reversal refuses if any `used` or
`refused` facts exist; code can be rolled back while retaining the expanded
audit schema. Reversal before first use restores the old metadata and should
run during maintenance because PostgreSQL checks the old non-null columns.
No audit history is deleted or rewritten.

The implementation uses the existing [DRF authentication extension point](https://www.django-rest-framework.org/api-guide/authentication/#custom-authentication)
and [PostgreSQL constraint validation](https://www.postgresql.org/docs/18/sql-altertable.html).
No dependency is added. Acceptance fixtures are in
`backend/tests/test_institution_api_440.py`; existing key-lifecycle tests remain
in `backend/tests/test_api_keys_w66.py`.
