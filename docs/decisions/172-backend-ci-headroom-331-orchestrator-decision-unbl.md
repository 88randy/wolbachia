---
id: 172
status: "Accepted by orchestrator for #331; measured PR CI required"
owner: "Orchestrator / Codex"
---
Backend CI headroom (#331), orchestrator decision: unblock merge timeouts by splitting heavy ordinary cohorts into additional matrix shards while keeping every test/assertion, each migration-owner module whole, ordered exhaustive disjoint exactly-once inventories and the combined 85% threshold. Move the eight complete ordinary Lab modules to regular-lab. Field and review already contain one whole owner each and exceeded 15 minutes, so authorize a documented temporary 25-minute timeout only for those two jobs; all others retain 15 minutes. Restore those limits after measured whole-owner execution plus finalization has headroom. One complete measured PR CI run is sufficient; no new SHA freezes or evidence packets, paid runner, retry, dependency or repository-setting change. This explicitly supersedes the original blanket 900-second restriction for those singleton owners without claiming the original target was met.
