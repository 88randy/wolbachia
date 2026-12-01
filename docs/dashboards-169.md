# W54–W56 audit (#169)

Audited against live #169 (no comments), merged #420 and #409, the generated
client at the branch baseline, W54–W56 designs and B-26/W-31 backlog ownership.

| Criterion                                                       | Exists at baseline                                                | Gap / implementation boundary                                                                                                                                                                                         |
| --------------------------------------------------------------- | ----------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| W54 route                                                       | Legacy `/dashboards/wolbachia-prevalence`                         | Add `/dashboards/prevalence`; keep the existing address compatible.                                                                                                                                                   |
| Prevalence contract                                             | Generated `/api/v1/dashboards/prevalence/`, `PrevalenceDashboard` | Replace the legacy W54 consumer only.                                                                                                                                                                                 |
| Valid-positive / valid-tested, n, Wilson 95%                    | All supplied by #420                                              | Display exact server figures, including measured zero and null bounds/reason.                                                                                                                                         |
| Partial weeks, exclusions, cutoff, informational target         | Supplied by #420                                                  | Display them; use API `epi_week`, never reconstruct its label.                                                                                                                                                        |
| Source drill-down                                               | API supports exact `link_filters`; no `/samples/` route           | Add a read-only, server-paged cohort list; require both sample and prevalence permissions.                                                                                                                            |
| Charts and equivalent tables                                    | Shared chart/table/scroll primitives                              | Reuse them with the same unsampled server figures and keyboard source links.                                                                                                                                          |
| Filters / cache ownership                                       | URL filters, organization query policy, W53 scoped pickers        | Reuse; discard previous figures when the cohort or authorization changes.                                                                                                                                             |
| Release/intervention provenance, multi-quadrant overlay and map | No prevalence context/grouping projection                         | Blocked by #122; do not infer or invent.                                                                                                                                                                              |
| W55 operations                                                  | Existing route and `/api/v1/analytics/operations/`                | Keep existing aggregates; explain missing complete metadata, fleet/supply/sync availability and exact source links. No `/dashboards/operations/` in the client. W55 figures have no source links: #122 owns that gap. |
| W56 comparison                                                  | Existing route and `/api/v1/analytics/comparison/`                | Keep existing view; complete figures, prevalence/context and exact source links remain #122. No `/dashboards/compare/` in the client.                                                                                 |
| Legacy laboratory comparison publication                        | Backend explicitly lists a blind-QA policy gap                    | Do not expand/reuse that reader for W54. Backend remediation is out of scope.                                                                                                                                         |
| Voided sample provenance                                        | `SampleSnapshot.voided` only                                      | Explicit cohort shows strike-through and badge; reason/author require a backend projection, tracked in #425.                                                                                                          |
| Themes, locale, reflow                                          | Existing shell/tokens/es-MX/en                                    | Verify W54 in both themes/locales, keyboard, 1440px and 320px expanded copy.                                                                                                                                          |

This is a partial delivery: **Refs #169**. Backend files and generated clients
are outside this change. No new formula, library, API, biological band, risk
category or release-stop claim is introduced. The API's current cutoff is an
observation time, not a frozen historical report.

The supplied designs show a 60% scientific threshold, sample map and release
bands. The merged OP10 contract takes precedence: Wilson 95%, informational
80% policy from the API, neutral unconfigured bands and an explicit context gap.
W54 uses one scoped series and an always available table until B-26 supplies
grouping and source provenance. The current W53 shell and tokens take precedence
over the older exported shell.

| Criterion                                                                                                           | Evidence                                                                                             |
| ------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| Exact prevalence/denominator/n/Wilson; zero versus unknown; partial weeks; source links and equivalent table        | `W54Page.test.tsx`; chart adapter regression uses server epi labels, null gaps and unchanged bounds. |
| Both permissions, unavailable area and clearing old results on scope transition                                     | `W54Page.test.tsx`; held-response scope regression.                                                  |
| Exact clipped dates/area/cohort, server sort/paging and no legacy flag mixing                                       | `prevalence-samples-query.test.ts`; `W54SamplesPage.test.tsx`.                                       |
| Explicit voided selection and clearing the source detail after scope loss                                           | `W54SamplesPage.test.tsx`.                                                                           |
| Dashboard → exact positive cohort → sample detail → back; focus return; themes/locales, axe and 320px expanded copy | W54 cases extending existing `web/e2e/w-53.spec.ts`, with synthetic `w-54-api.ts`.                   |
| W55/W56 limitations and removal of misleading source links                                                          | `LegacyDashboards.test.tsx`.                                                                         |

Loaded skills: `ponytail`, `vercel-react-best-practices`,
`vercel-composition-patterns`, `modern-web-guidance:modern-web-guidance`,
`web-design-guidelines`, project `ui-ux-standards`, `dashboard-designer` and
`chart-builder`. `dataviz` was not found in the installed Claude skills/plugins.
The existing approved issue/design and the owner's explicit delivery instructions
govern implementation and publication; no extra design approval was introduced.
