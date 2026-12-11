---
id: 166
status: "Implemented and locally web-validated for #34; current CI and missing API acceptance remain pending"
owner: "Codex / orchestrator"
---
W29 shift validation (#34): consume only the existing generated shift API; preserve open/closed lifecycle separately from immutable approve/observe audits and require a reason for both commands. Use the real UUID in the detail route because no human shift code exists; never synthesize names, coordinates, metrics or point history. Freeze the reviewed revision, fence each owner by session revision, and require a post-failure read plus explicit review before retrying an uncertain/conflicting command. Keep audit drafts in RAM under the current record/identity. Missing GPS/summary and per-point W4 projection remain explicit API gaps; whole-shift validation adds no partial-approval decision.
