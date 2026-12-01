# Synthetic browser screenshots

`169-w54-{light,dark}-1440.png` show the authoritative W54 prevalence contract
with synthetic sample cohorts from `web/e2e/w-54-api.ts`. The extended W53/W54
spec checks exact source filters, keyboard detail focus return, es-MX/en,
light/dark, axe, chart text contrast and 320px reflow with expanded text. Refresh
only with `E2E_SCREENSHOTS=1`; ordinary runs write to Playwright output.
The captures do not imply live API or production validation. Release/intervention
context and the multi-quadrant design remain unavailable pending #122.

`38-w53-{light,dark}-{1280,1440}.png` show W53 with synthetic B-4471 lab
observations from `web/e2e/w-53-api.ts`. The chart/table journey checks both
languages and themes, keyboard links, WCAG AA and overflow at 1280/1440 CSS pixels,
plus 320 CSS pixels with 30% expanded text.
The separate R8 journey reaches the bag's lab value in four activations. These
images demonstrate the supported no-threshold state; they do not imply configured
scientific bands or production validation.

W53 e2e captures go to Playwright test output by default. Refresh these versioned
PNGs explicitly with `E2E_SCREENSHOTS=1` when running `w-53.spec.ts`; ordinary
verification runs do not overwrite documentation assets.

`357-write-offs-light-320.png` and `357-write-offs-dark-320.png` show W17's
Include voided state at 320 CSS pixels using the synthetic allocation fixtures in
`web/e2e/w-11.spec.ts`. That journey also checks W14, W15, W16 and W39 in es-MX/en,
both themes, with 30% longer translated copy, keyboard controls and axe. These
representative images use the original copy; expanded-copy captures stay in the
Playwright artifacts. Real ledger effects and authorization are tested separately
against the isolated PostgreSQL suite.

`W05-notifications-light.png` and `W05-notifications-dark.png` show synthetic
W5 inbox/preferences fixtures from `web/e2e/w-08.spec.ts`. The journey covers
light/dark, es-MX/en, keyboard focus/return, axe, +30% text and 320 CSS pixels.
These images do not establish live producer or email-delivery acceptance.

The `w160-*` images show W30, W31 and W33 using service-free synthetic R7
fixtures from `web/e2e/w-19-api.ts`. Light/es-MX and dark/en are representative
views; `web/e2e/w-19.spec.ts` checks all four theme/language combinations.
These images demonstrate UI layout, not live API or production acceptance.

The `w30-w34-*` images show scanner-first W34 reception with the synthetic
fixture in `web/e2e/lab-reception.spec.ts`. The same journey checks light/dark,
es-MX/en, 320/1280 CSS pixels, expanded boolean field facts and no-paddle form,
keyboard focus, axe and +30% text. No physical scanner or live Lab API is implied.

The `w149-w64-*` and `w154-w18-*` images show incident-type configuration and
biological lot monitoring using the synthetic fixtures in `web/e2e/w-06.spec.ts`
and `web/e2e/w-12.spec.ts`. Light/es-MX and dark/en are representative desktop
views. Both journeys check all four language/theme combinations, 320 CSS pixels,
expanded text, keyboard focus and axe. Condition values and named assignees are
synthetic; these images establish layout rather than live API or production use.
