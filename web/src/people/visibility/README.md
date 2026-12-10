# What the person sees (#460)

`VisibilityControl` is the W50 (course) and W51 (rubric) control for the subject visibility of
one item: three levels (`full`, `outcome_only`, `selected`), the parts to show when `selected`, a
preview with sample values, and the history of published versions with author and date.

- Shown only with `training.manage` in `GET /api/v1/me/`; the backend checks it again.
- Reads and publishes through `packages/api-client`
  (`/api/v1/trainings/{id}/visibility/`, `/api/v1/evaluation-rubrics/{id}/visibility/`).
- Saving publishes a new version with `expected_revision`. A `409` shows the conflict and reloads
  the current setting (the form restarts from the new revision). `400` `visibility_parts_required`
  and `visibility_part_unknown` show on the parts field.
- An identical retry reuses its `command_id`; any change of the draft is a new command.
- The always-visible parts come from the server, are ticked and locked, and are labeled in text.
- Strings live in `packages/i18n` under `trainings.visibility.*` (one label, hint and sample per part).
