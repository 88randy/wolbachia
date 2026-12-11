---
id: 165
status: "Implemented for #160; current CI and independent review required"
owner: "Delegated web implementer / Codex"
---
W30/W31/W33 (#160) consume append-only review, relocation and closure contracts without changing backend authority. Keep ingest, decisions and actual effect/task/closure receipts distinct. Exact current nonplaceholder reads and explicit scope modes gate commands; mandatory safety blockers cannot be overridden. Preserve permitted RAM reasons across replaceable reads, purge denied drafts and retire obsolete scope data. Freeze reviewed revisions/reasons, fence late publication by session plus current authorization entry, and never replay writes after conflict or reauthentication. Review causes are not unique human codes; retain the returned opaque selection UUID. Relocations retain point identity and send undecided revision 0; closure sends only expected_revision and lists every authoritative blocker/unblocker. No invented export, evidence URL, trap metric, responsible name or safety clearance.
