---
table: "configuration"
order: 110
term: "moneda de la organización"
code_name: "organization currency"
api: "`Organization.currency`, `/me/` `organization.currency`, `/organization/currency/`"
---
ISO 4217 alphabetic code of fuel amounts (#462 S4). Changed only with a reason; each change is an insert-only `CurrencyChange`. Recorded amounts keep their own currency (no conversion).
