# public_counting

Public egg counting link (#458, ADR 228). Outside contributors mark eggs on their own egg paddle
photos; staff review each submission before it can enter the W72 training dataset.

## Tables (all insert-only, SQL guard `<table>_guard`)

| Model | Purpose |
| --- | --- |
| `PublicCountingSettings` | Per-organization switch and default link quota (newest row wins). |
| `ContributionLicenceVersion` | Licence text per version and locale. No default text ships. |
| `ContributionLink` / `ContributionLinkRevocation` | Expiring link; only the token SHA-256 is stored. |
| `ContributionUpload` | Ties an anonymous `uploads.Upload` (purpose `public_egg_annotation`) to its link. |
| `PublicEggSubmission` | Marks on one sanitized photo, idempotent by `(link, client_submission_id)`. |
| `PublicSubmissionDecision` / `PublicSubmissionDecisionVoid` | Revisioned review; a void reopens the submission. |
| `PublicExportItem` | Public rows selected by a W72 export with `source` `public` or `both`. |

## API

Staff (session auth, per-organization scope):

- `GET|PUT /api/v1/public-counting/settings/` (`public_counting.manage`)
- `GET|POST /api/v1/public-counting/licences/` (`public_counting.manage`)
- `GET|POST /api/v1/public-counting/links/`, `POST .../links/{id}/revoke/` (`public_counting.manage`); the token appears only in the create answer.
- `GET /api/v1/public-counting/submissions/`, `GET .../{id}/`, `GET .../{id}/image/`, `POST .../{id}/decision/`, `POST .../{id}/decision/void/` (`public_counting.review`)

Public (no authentication, token in `X-Contribution-Token`, never in the path):

- `GET /api/v1/contribute/{org_slug}/?locale=` returns organization name, licence and limits.
- `POST /api/v1/contribute/{org_slug}/uploads/` raw image body (`image/jpeg`, `image/png`, `image/webp`).
- `POST /api/v1/contribute/{org_slug}/submissions/`

Every failure to resolve a usable link answers 404 `contribution_link_unavailable`.

## Isolation rules

- Public rows never reach lab counts, W35, W53, the portal or official exports.
- Anonymous uploads have no uploader, so no staff upload or attachment route can reach them; the
  reviewer reads the image only through `submissions/{id}/image/`.
- Settings: `THROTTLE_CONTRIBUTE_READ_RATE`, `THROTTLE_CONTRIBUTE_WRITE_RATE`,
  `PUBLIC_COUNTING_LINK_DAILY_CAP`, `PUBLIC_COUNTING_PENDING_CEILING`.
