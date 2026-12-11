# Web screen inventory (W1–W74)

Source: Wolbachia web design canvas. Screens are designed at 1280×800. W2, W22, W53 and W54 also exist at 1440×900. English variants: W2, W35, W53. Dark variants: W53, W54.

## Profile codes

| Code | Profile | Status |
|---|---|---|
| SUP | Supervisor (center) | decided |
| ENT | Entomologist (lab) | decided |
| PRO | Promoter (community) | decided |
| ADM | Admin | decided |
| COO | Coordinator (supervisor of supervisors) | [PENDING] own profile or SUP scope |
| ALM | Warehouse | [PENDING] own profile or permission set |
| REG | Regulatory / privacy | [PENDING] own profile or ADM permission set |
| GOB | Government, external read-only (portal) | [PENDING] confirm |

"Profiles" in the table below is the **design proposal**. The final mapping lives in the role matrix (W65), and the backend is the source of truth.

## Global states

These apply to every screen. Designed once on the global-states board; they are not repeated per row:

- loading (skeleton)
- empty, with what the screen is for and the first action
- error, with retry
- offline / API unreachable
- no permission
- blocked (reason + who unblocks)
- voided record (struck through, reason, author)
- success toast

## Inventory

| Code | Screen | Profiles | Designed states / variants | Journey |
|---|---|---|---|---|
<!-- docs-index:rows -->

## Journeys (clickable prototype)

| Journey | Flow |
|---|---|
| R1 | Biological lot: register, print labels, dispatch, reception with missing papers, close D-0042 |
| R2 | New version of quadrant C-07: resolve points left outside, plus 4 points in a new block |
| R3 | Lab receives 20 bags and counts (see the design adjustment below) |
| R4 | UIEB shipment / Annex VI with the RFC column empty |
| R5 | First permit type, a permit, suspension, release blocked |
| R6 | Critical incident overdue, escalated and closed with evidence |
| R7 | Approve relocation OV-011 and observe a shift |
| R8 | From the block-level index (PHMR) to the bag in under five clicks |
| R9 | Versioned parameter: revisit frequency from 7 to 6 days |
| R10 | Government portal |

## Design adjustments pending (from decisions taken after the design)

1. **No field egg count.** W34, W35, W36, the W53 drill-down and journeys R3/R8 show a "field egg count" and send a bag to recount when field and lab differ by more than 10 %. Both are wrong. Mobile only sends whether the egg paddle is present and, if so, whether it has eggs (Yes/No).
   - Replace the field column with that value.
   - **[PENDING]** What triggers a recount. Options: random sample, a second-entomologist rule, or a count outside the expected range.
2. **Parameters per organization.** W62 is designed "per region". The decision is per organization. **[PENDING]** Is there a regional override inside an organization?
3. **"Other (specify)".** It is guaranteed in incident types (W64). It must also be checked in every open list (relocation reasons, write-off reasons, intervention types, ARCO types, etc.).
4. **Small text.** Some badges and chart labels use 10–11px. Raise them to at least 12px.

W22-W24 implementation (#157): [geography workflow](../web/src/quadrants/README.md). W24 is a section of /quadrants/<code>/versions.
