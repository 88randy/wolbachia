---
id: 232
status: ""
owner: ""
---
Organization currency (#462 S4): `Organization.currency` is an ISO 4217 alphabetic code (default and backfill `MXN`), validated against the committed SIX List One file `backend/organizations/data/iso4217.json` (published 2026-09-17; no dependency). `/me/` and `/organization/` expose it; it changes only through `POST /organization/currency/` (`organization.update`, `expected_revision`, reason 5–500 chars), which appends an insert-only `CurrencyChange` (previous, new, reason, author, server time) and a configuration revision whose snapshot now carries `currency`. Amounts are never converted: each `FuelLoad` keeps the currency it was captured in, and the web formats each amount with `Intl.NumberFormat` in its own recorded currency. `fuel.load` is rejected with `fuel_currency_mismatch` (`params.currency`) unless its currency equals the one in effect at its `device_time` (the `previous_currency` of the first later change, else the current one), so offline drafts begun before a change stay valid. The phone takes the draft currency from the stored `/me` profile when the draft begins (fallback `MXN` only for profiles stored before this change).
