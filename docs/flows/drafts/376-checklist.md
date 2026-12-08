# Proposed addition to #376 (not published)

Proposed comment for #376 (ESLint and i18n baselines). Three small items found by the flows map are i18n keys or unsafe typing of the kind #376 burns down. Gap IDs link to the flow file with the evidence.

- [ ] SUP-01-G2: add `reviews.reason.sourceRejected` (es-MX and en), so a rejected W30 item does not read "Needs review". [SUP-01](../sup-01-review-queue.md)
- [ ] REG-04-G3: the W60 action filter includes `user.temporary_password` (`web/src/regulatory/reg-queries.ts:98-108,192-198`). [REG-04](../reg-04-access-log.md)
- [ ] POR-01-G3: portal JSON uses the generated schemas instead of `asRecord` and `as unknown as Polygon` (`web/src/portal/portal-data.ts:122-139`). [POR-01](../por-01-portal.md)
