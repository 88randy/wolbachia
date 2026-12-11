---
id: 87
status: "Accepted (#32)"
owner: "PYROBYTE"
---
Void reasons (#32): the minimum is 10 characters after trimming (delegated by the owner to the orchestrator, 2026-11-04), enforced by the backend in one validator used by every void path and configurable with the `VOID_REASON_MIN_LENGTH` setting (default 10, clamped between 1 and 1000). The error is `void_reason_too_short` with `{min_length}`, never text. `GET /me/` carries `limits` so the web form mirrors the value instead of hard-coding it; the form still shows the server's number if the answer differs. Free text only: the design's "Motivos de anulación" catalog with "Other (specify)" is [PENDING] client decision. The limit is a deployment setting, not per organization: if it ever becomes per-organization it moves to a `RuleParameter` and the rules snapshot (the phone would then learn it offline). Only visible characters count toward the minimum, and control and bidirectional characters are refused (void_reason_invalid_characters), so blanks and invisible text cannot satisfy it. Number 87 because #29 (PR #74) takes 85 and 86
