---
id: 86
status: "Accepted (#29)"
owner: "PYROBYTE"
---
Shared `DataTable` and `FilterBar` (#29, `web/src/data-table/`): the table state lives in the address (`useTableUrlState`: filters, `ordering`, `page` or `cursor`, `include_voided`), is validated on every read, and what is unknown or invalid is ignored and named in a notice. TanStack Table 9.3.1 is only the row, column and selection model (decision 21); sorting, filtering and paging are server requests, never work on a full dataset in the browser. Voided details (badge, reason, author) are always visible, not on hover, because hover-only content fails keyboard and touch (WCAG 1.4.13). "Previous" and "Next" use `aria-disabled` so focus is not lost on the last page. The export goes through `requestExport` (a typed-call bypass in one place until the OpenAPI schema has export operations). First consumer: W67 phones, `/settings/phones`, permission `device.read`; W62 (#36) is the second and must use the component
