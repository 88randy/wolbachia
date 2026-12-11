---
id: 142
status: "Accepted (#280, decided by us on behalf of the client)"
owner: "Lead / Codex"
---
Conditional catalog availability (#280): activate/deactivate accept an optional nonnegative Catalog version, compared under the existing Catalog then item lock before mutation or a no-op. Stale intent fails with the existing conflict and preserves newer state, audit and revision; omitted versions retain bodyless callers. Return the exact locked Catalog instance so catalog_version identifies this write even if another writer commits before serialization. Conditional Undo must carry that returned version; a client preflight read or matching active flag cannot resolve an ABA sequence. Preserve existing Other/capacity/permission/default/snapshot rules and adopt this API separately in #218.
