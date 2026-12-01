# Portal disclosure policy (#439)

The existing public read-only routes remain organization-slug addressed:
`/api/v1/portal/<slug>/`, `releases-by-week/` and `coverage/` below that prefix.
An inactive organization, a disabled portal or a disabled section remains 404.
Institutional readers use the same canonical disclosure mask before scope is
applied; another scope cannot republish a complementary hidden cell.

Every payload includes `suppression_policy_version`. Home retains its scalar
`indicators.values` map and adds `indicators.suppressed`, a boolean map keyed by
the same indicator names. Weekly rows and coverage areas have `suppressed`.
When true, their numerical cells are null. Weekly release count and quantity
are protected together. A zero-data population has no suppressed cell, while a
zero laboratory denominator gives null positivity with suppression false.

**[ASSUMPTION]** Contributors are distinct scheduled release tasks or distinct
ovitraps within a quadrant/week, rather than modeled premises. The deployment
defaults are `PORTAL_MIN_CELL=10`, `PORTAL_SUPPRESSION_POLICY_VERSION` set to
`portal.suppression.v1` and `PORTAL_EXCLUDE_OPEN_BLIND_COUNTS=true`. Minimum cell
size must be at least 2; the version must be nonblank. The response version
also identifies the actual threshold and open-QA setting. These are engineering
safeguards, not a legal conclusion about anonymization.

Nonempty small cells are hidden, then complementary suppression iterates over
week and quadrant margins. If a margin has exactly one hidden child, its smallest
remaining nonempty child is hidden too (period/area breaks ties). Coverage
withholds every quadrant total containing a hidden week; home withholds totals
containing any hidden child. Cutoffs are also withheld with hidden release cells.
There are no arbitrary public date/area filters that could bypass this matrix.
Aggregate responses use `Cache-Control: no-store` so the next server read
observes source corrections and portal withdrawal.

Only effective, nonvoid sources contribute. `egg_positivity` is the percentage
of current lab-counted, non-index-excluded readings whose current count is
positive. It reuses W53 selection/arithmetic without an actor-based predicate.
Voided counts and, by default, open independent requests do not contribute.
Public reads create no person's numeric-disclosure receipt. This is a live view;
later corrections affect subsequent responses, not a frozen publication.

W69/W70 preserve nulls and the explicit protected state through home cards,
weekly aggregation, tables, chart tooltips, map levels and browser CSV. Spanish
uses “Dato protegido”; English uses “Protected figure”. A partially protected
week is not rendered as the sum of its published quadrants. This state is a
text/pattern addition to the existing portal design, not a new indicator.

Risk checks live in `backend/tests/test_portal_privacy_439.py` and
`web/src/portal/portal-privacy.test.tsx`; W53 and regulatory module tests guard
existing arithmetic and public activation. The official
[Django expression reference](https://docs.djangoproject.com/en/5.2/ref/models/expressions/)
documents the reused `Subquery`, `Exists` and `OuterRef` APIs.
