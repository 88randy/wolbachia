# Drafts (not published)

Checklists proposed for open issues and new-issue drafts, built from [gaps.md](../gaps.md). Nothing here is on GitHub yet; the owner or the lead publishes them.

## Additions to open issues

| Draft | Items | Why it goes there |
|---|---|---|
| [431-checklist.md](431-checklist.md) | 86 (12 bugs before the test, 16 bugs before release, 21 setup steps, 37 verification items) | #431 is the pre-release acceptance and its rule is "every finding is fixed in its own small PR"; defects, setup and untested screens found by the map belong to that pass |
| [120-checklist.md](120-checklist.md) | 17 | ARCO, transfer authorizations, retention, RFC export and the privacy notice are #120's subject; several items only confirm scope it already has |
| [146-checklist.md](146-checklist.md) | 6 | app version, signed APK, update channel and device blocking are dedicated-device provisioning and upgrades |
| [454-checklist.md](454-checklist.md) | 5 | label scan, print receipts and label pools are the label lifecycle |
| [18-checklist.md](18-checklist.md) | 3 | KMS keys, SMTP and the production tile source are deploy configuration |
| [376-checklist.md](376-checklist.md) | 3 | missing i18n keys and hand-parsed typed JSON are the baseline debt #376 burns down |
| [457-checklist.md](457-checklist.md) | 10 | W42 larval screens, W71 portal downloads, Annex VI and the W56 laboratory read models are already larval and reporting scope in #457 |

Total: 130 items on 7 existing issues.

## New issues

| Draft | Why no open issue fits |
|---|---|
| [new-lab-qa-config-screens.md](new-lab-qa-config-screens.md) | the web side of lab QA (W36 recount entry and adjudication, W37 paddle actions, W38 create/void, W41 register, notify, deliver and void, lab methods and policies) has no owner: #162/#163 closed backend-only, #457 is larval and reporting |
| [new-courier-own-records-read.md](new-courier-own-records-read.md) | self-scoped reads of a courier's own certificates and evaluations are new permission scope; granting office codes is not a fix |
| [new-offline-map-manifest.md](new-offline-map-manifest.md) | **conditional**: only if the owner wants "departure requires an offline map"; otherwise dropped and the dead path cleaned up as backlog |

## Net open-issue change
- Issues closed by this work: 0.
- New issues: +2, or +3 if the owner answers yes on the offline map.
- Net: +2 (or +3). Everything else goes to existing issues or the backlog in [gaps.md](../gaps.md).

## Choices that deviate from a flow file's proposal
- FLD-14-G1/G2 (accident without an open shift), SUP-07-G1 (notice delivery), INV-07-G1 (unknown extra at reception), ACC-02-G1 (W48 users without email), INV-03-G1, INV-11-G1 and FLT-03-G1 were proposed as new issues by their flow files. They are defects in existing features, so they go to #431 as pre-release fixes.
- DSH-03-G1 (W55 supply and sync sources) was proposed as a new issue; it stays in the backlog until the owner says which facts define those figures.
- SUP-08-G1, SUP-09-G1 and GEO-02-G1 were "owner question, then new issue"; they go to #431 after the owner answers, since each is a guard on an existing feature.
