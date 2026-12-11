---
id: 125
status: "Accepted (#209, owner-specified contract)"
owner: "Owner / Codex"
---
Local PIN rule seed (#209): define pin_max_attempts as a per-organization versioned integer count, default 3, inclusive bounds 1..10, using the existing parameter seed, value validator and rules snapshot. The owner-specified limit governs the mobile offline PIN gate (#7), independently of online login lockout and local password attempts. New organizations receive the default; seed_organization_defaults --apply adds missing definitions/defaults to existing organizations while preserving administrator versions and append-only history. No new bundle field, schema shape, dependency or lock order is introduced.
