# Scheduling

W25-W27 reuse this module at `/quadrants/assignments`, `/quadrants/schedule` and
`/quadrants/risk`, with an in-memory preview/apply wizard at
`/quadrants/risk/import`. Existing `/scheduling/*` addresses remain supported.
W32 interventions and the weekly-cycle home retain their existing contracts.

Read the [audit, contract gaps and criterion-to-test map](../../../docs/web-w25-w27.md)
before extending these screens. Generated DTOs remain authoritative. #419 added the
schedule `center` filter (W26) and the assignment history quick view (W25).

`SchedulingAccess` intersects action permissions with explicit center/quadrant
scope and keys editor lifetimes by context. `useSchedulingGuard` protects writes;
read queries use `orgScopedQueryOptions`. URL state owns server filters/order/page
and the selected epi week/day; imports and move-dialog drafts stay in memory.

Run `npm run test -w @wolbachia/web -- src/scheduling src/ui/picker-a11y.test.tsx`
and the W25-W27 browser journey in `web/e2e/w-16.spec.ts` against a task-owned
`E2E_BASE_URL`. See `web/README.md` for the production-preview command.
