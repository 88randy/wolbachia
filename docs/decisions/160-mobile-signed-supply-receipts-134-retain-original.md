---
id: 160
status: "Implemented for #134; current CI and independent review required, native qualification pending."
owner: "Delegated mobile implementer / Codex"
---
Mobile signed supply receipts (#134): retain original assignment/release/line/unit/reconciliation pins and exact decimal actuals; a changed plan never rewrites physical receipt. One existing projection writer plus raw-draft/session/owner/shift SQL CAS owns local edits and atomic draft/outbox/signature enrollment. Adopt raster bytes before phone-saved feedback; the existing SyncEngine waits for the exact verified signature while unrelated events proceed. No-file drafts already retain original owner, and schema17 is additive after unchanged1-16. Canonical later review outcomes remain separate from immutable ingestion. Current supplies feed lacks human codes/unit labels and per-action grant vectors; display UUIDs without guessed conversion and retain backend exact-action revalidation. B10 declares only signature, so damage photos remain visibly local-only. No native/device/API qualification or scientific/stock authority is inferred.
