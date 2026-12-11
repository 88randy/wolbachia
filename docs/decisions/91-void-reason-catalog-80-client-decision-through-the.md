---
id: 91
status: "Accepted (#80)"
owner: "Client / owner"
---
Void reason catalog (#80), client decision through the owner on 2026-11-04: the open per-organization `void-reason` catalog supersedes OP15 and the free-text-only UI provision of decision 87. Store a stable `void_reason_code` alongside the text; `other` requires the existing #32 validator, regular choices allow an optional note without a minimum. Seed default items plus enforced Other for existing and new organizations; the final item list is [PENDING] client/entomologist. HTTP refuses inactive choices; an old phone snapshot naming a known deactivated choice lands `in_review` with `void_reason_code_deactivated` and leaves the target intact until supervisor acceptance (#22). Unknown or foreign codes are rejected without disclosing another organization. The catalog item is read without a lock: a deactivation racing a void is equivalent to the void committing just before it, and an item lock would add a lock edge against sync-batch target locks (deadlock risk found in adversarial review).
