# W53 entomology drill-down (#38)

## Audit and implementation plan

| Criterion | Existing implementation | Gap to implement |
| --- | --- | --- |
| Dashboard route and organization-scoped queries | Generic W53, W54 and W55 | Dedicated weekly W53 projection; preserve other dashboards |
| Charts and keyboard table | Shared chart/table primitives | Link each W53 figure to the scoped records |
| Block → point → reading → bag | Existing paged list APIs and bag provenance | Human-code route and URL filters across the journey |
| Laboratory numbers | Existing lab result reads and QA disclosure policy | Aggregate only effective, visible laboratory counts |
| Week, numerator, denominator, exclusions | Generic dashboard has some raw chart values | Explicit org epi week, partial marker and null reason |
| Organization bands | No entomology band configuration exists | No default bands; expose and explain the absent configuration |
| Light/dark, es-MX/en, 1280/1440 | Existing shared tokens and translations | W53-specific browser coverage and screenshots |

1. Add a dedicated read projection under `backend/analytics/`, with server-paged
   block rows, existing lab-average arithmetic, exact scope and disclosure policy.
2. Regenerate the client from backend source twice and verify stability.
3. Compose W53 from existing UI primitives. Keep filters and paging in the URL.
4. Add paged drill-down views using existing point, reading and lab-count APIs.
   Preserve week and human codes. Do not add scientific formulas or sample bands.
5. Test the contract and edge cases at the cheapest layer; prove the R8 journey,
   keyboard access and theme contrast in Playwright; run the requested checks.

Design references: W53 PNG variants and B07, B11, B25, B26. Issue decisions replace
sample field counts and unconfirmed formulas. No new dependency is required.
