---
id: 214
status: "Accepted (#457, lead-delegated)"
owner: "Claude"
---
Larval dashboard, export notices, revisions and previews (#457): `GET /dashboards/larval/` reuses `larval_survey.read` (no new permission) and sums live raw counts before evaluating the named protocol (never an average of per-survey indices); aggregates are not banded [ASSUMPTION]. `export.ready`/`export.failed` are operation notices to the requester only. `ReportRevision` (privacy, insert-only, revision >= 2, reason 10..1000 chars) links a revised `ExportJob` to its original, which keeps its retained facts; revising re-runs the original request, never edits an artifact. Preview reads the stored artifact through `open_export_artifact` (same authority, expiry, RFC-grant and hash checks): first 50 rows as JSON or a generic table PDF; no legal edition (E-Ov2, Annex VI) is rendered or implied. An expired original keeps its metadata but its file is gone (24 h rule, decision 212).
