---
id: 66
status: "Accepted (#5)"
owner: "PYROBYTE"
---
Events of a final upload land `in_review` with `final_upload_after_revoke`; the answer carries `X-Session-Revoked: true` and an empty `changes`. Precedence: `rejected` over `in_review` (final upload, then a handler's own, then `clock_skew`) over `accepted`. #4 makes the final upload opt-in by an administrator (default off)
