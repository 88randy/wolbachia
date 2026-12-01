# Assignment, schedule and risk import (W25-W27, #158)

## Audit before implementation

The GitHub issue and its empty comment thread were read on 2026-12-01. The branch
started at the current `origin/master`. Existing screens in `web/src/scheduling/`
were retained; there is no second scheduling implementation.

| Criterion | Existing implementation | Gap addressed / remaining |
| --- | --- | --- |
| Required routes | W25/W26/W27 at `/scheduling/assignments`, `/scheduling/plan`, `/scheduling/risk` | Added `/quadrants/assignments`, `/quadrants/schedule`, `/quadrants/risk` and `/quadrants/risk/import`; old addresses redirect with their search parameters. |
| Assignment and load/target | Courier columns, quadrant cards, drag, immediate PUT with revision and Undo; weekly load meter | Added keyboard Move dialog, server filters/order/page, per-column target, visible blockers and workload read failure. |
| Day/week schedule | Matrix, selected week/day/courier, risk-grouped summaries, generated tasks and pending reassignment | Added server paging, supported quadrant/code filters, read-error retry and visible authoritative order. |
| Concurrent reassignment | Page schedule revision and completed-task exclusion | Show coded failure and exact scoped task-code lookups for current owners; retain intended destination; require another explicit confirmation. |
| Risk preview/apply | Multipart upload, immutable preview, separate apply using import id/revision, coded row errors | Validate unknown JSON before enabling Apply; preserve server week, retry identity and keyboard focus. |
| Persisted risk provenance | Server-paged category/source/protocol table and code/week filters | Show source, protocol, revision, author and organization-zone timestamp; forward block/quadrant filters. |
| Permissions/context | Org-scoped queries and action codes | Intersect both explicit scope dimensions; discard obsolete context and dialogs/previews; hide forbidden writes; guard asynchronous writes. |
| Accessibility | Shared tokens, themes, dialogs and i18n | Keyboard picker regression fixed with the existing search input; live feedback and focus return covered by the journey. |
| Schedule center filter | **Missing contract:** generated `schedule_list` has no `center` parameter | A URL or shell center displays the limitation and blocks reads/generation, with an action to view all authorized centers. Do not filter one server page locally. |
| Historical offline assignment | Current assignment-version id and task ownership revision exist | **Missing contract:** no web history read for superseded assignment versions / late offline work. Do not manufacture history from current ownership. |

## Contract boundaries

All network operations use the generated client. `schedule.read` grants reads;
`schedule.manage` grants assignment/generation/reassignment; `risk_import.apply`
grants upload/preview/apply. Both center and quadrant scope must explicitly allow
access. The backend still authorizes every object and returns identical scoped
results for unknown and inaccessible codes.

The API owns filtering, paging and schedule order (risk, due date, point code,
action, id). Cards and risk summaries group only the returned page. Load comes
from the server's full authorized daily aggregates, independently of card-page
filters; it is a configurable daily workload goal, not capture authority or a
capacity guarantee. Courier choices reuse the existing scoped names lookup;
eligibility remains server-validated.

The context key includes user, organization, permissions/scope and active center.
Changing it remounts editors and cancels obsolete reads. Each write captures a
session/context guard before sending and checks it before subsequent requests,
feedback or invalidation. Reauthentication never silently replays a failed write.
Risk form input stays in memory. No preview restoration endpoint is assumed.

Assignment and task corrections append ownership versions. These resources expose
no void/delete endpoint, so no invented correction action is shown.

## Criterion to evidence

| Criterion | Evidence |
| --- | --- |
| Keyboard assignment; load/target; hidden forbidden and blocked states | `web/src/scheduling/w25.test.tsx`; `web/src/ui/picker-a11y.test.tsx` |
| Server paging/filters and failed-day retry | `web/src/scheduling/w26.test.tsx` |
| Stale409 current ownership and retained destination, no silent retry | `web/src/scheduling/w26.test.tsx`; one browser wiring journey |
| Risk ordering, completion summaries | `web/src/scheduling/w26.test.tsx` |
| Preview/apply separation, row errors, malformed JSON, stable retry id/revision, provenance/filter forwarding | `web/src/scheduling/w27.test.tsx` |
| Empty explicit scope denied; obsolete upload cannot create preview | W26 and W27 component tests |
| Organization ISO/MMWR boundary and invalid URL date | `web/src/scheduling/week-dates.test.ts` |
| Keyboard focus/return, polite feedback, light/dark, es-MX/en, axe, 320px and 30% expanded text | `web/e2e/w-16.spec.ts`; desktop screenshots under `docs/screenshots/158/` |

The browser journey uses a production build, a task-owned Vite preview port and a
synthetic API. It proves frontend wiring and rendered accessibility; it does not
prove live backend integration or physical phone/tablet behavior.

## Design differences

- The existing application shell and shared visual system supersede the 2026-11-03
  PNG shell. Existing immediate revisioned assignment saves/Undo are retained.
- The generated risk scale is low/medium/high, rather than the design's four
  sample bands. Source/protocol are retained without scientific defaults.
- Any import row error blocks the whole application. Invalid rows are not silently
  ignored as the design sample suggests.
- No server proximity/split proposal or confirmed phone-notification delivery is
  exposed by this contract; the destination is chosen explicitly.
- The Move dialog cannot project resulting load: assignment rows expose a
  courier-wide current-week load, not a quadrant point count, and assignment
  changes do not reassign existing pending tasks. No generation preview exists.
- Import previews expose accepted rows and coded errors, without the current
  category or an authoritative full-file row count when parsing stops early.
  The accepted-category summary is retained; the complete file/change/unmatched
  KPI strip and Before/After columns remain unavailable.
- Dates use the organization zone and ISO/MMWR epi convention, including labels.
- No new library, API, backend table or production deployment is introduced.

Issue #158 remains referenced rather than closed because the center-filter and
historical-assignment contracts above belong to B-12 (#109).
