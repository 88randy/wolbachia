# Larval EA-1 surveys (#119, B-23)

Optional module (W42), disabled per organization by default (decisions 206-207).
`models.py` holds append-only `LarvalModuleSetting`, `LarvalSurvey` and `LarvalSurveyVoid`
(insert-only DB guards, same-organization quadrant FK, center must equal the quadrant's center).
`protocols.py` is the code-owned named protocol (`op08-historical-v1`): metrics, formulas, units and
the one half-up rounding. `selectors.py` computes results on read and resolves #411 bands once per
response (constant queries). `services.py` takes the organization lock to order gate, code sequence
and insert. Ovitrap egg data is never an input.

[ASSUMPTION] OP08 historical manual, not the 2024 Annex 5; ICP/IRP/Breteau are unverified until an
organization adopts them. See `docs/api-conventions.md` (Larval EA-1 surveys).
