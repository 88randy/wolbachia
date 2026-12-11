---
id: 179
status: "Owner decision"
owner: "Owner"
---
Government portal W69–W71 stays public and read-only, reached by the organization slug (`/portal/<slug>`, `/api/v1/portal/...`), with no login and no TOTP (owner decision 2026-11-25). It shows only aggregates; small-cell suppression and differencing protection (#124) still apply because anyone can read it. Institution access by API key (W66) is unchanged. Supersedes the authenticated-portal assumption in #124, #125 and #175.
