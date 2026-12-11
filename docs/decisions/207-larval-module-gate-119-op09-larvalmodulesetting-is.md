---
id: 207
status: "Accepted"
owner: "Orchestrator"
---
Larval module gate (#119, OP09): `LarvalModuleSetting` is an append-only history (latest row wins; no row = disabled, default adoption); `larval_module.enable` writes it, `larval_survey.read` reads it. Disabled means every write (create and void) answers `409 module_disabled` with a safe `blocked_by`; reads of history stay allowed. Surveys carry `quadrant` (center derived and DB-checked), are scoped by `larval_survey.*` AND center AND quadrant, and a payload naming egg/ovitrap sources (`egg_count`, `eggs`, `reading`, `ovitrap`, `bag`, `paddle`) is `400 source_mixing_not_allowed`. Void is an appended `LarvalSurveyVoid` with free text (min 10 visible, max 1000); nothing depends on a survey, so no dependent 409 exists yet.
