# organizations/data

Vetted reference data committed to the repo (no runtime dependency).

## iso4217.json

Every distinct alphabetic currency code (`Ccy`) of ISO 4217 List One, sorted. It backs
`validate_currency_code` (`Organization.currency`, #462 S4).

- Source: SIX Financial Information, the ISO 4217 maintenance agency,
  <https://www.six-group.com/dam/download/financial-information/data-center/iso-currrency/lists/list-one.xml>
- List published (`Pblshd`): 2026-09-17. Retrieved: 2026-12-10.
- 178 codes, including fund codes (`MXV`, `USN`, …) and the X-codes (`XAU`, `XTS`, `XXX`, …),
  exactly as the list carries them. Withdrawn codes (List Three) are not included.

To update: download List One again, replace `codes` with its distinct `Ccy` values, update
`published`, and keep every currency an organization already uses (a removed code would make
`full_clean` fail for that organization; change its currency first).
