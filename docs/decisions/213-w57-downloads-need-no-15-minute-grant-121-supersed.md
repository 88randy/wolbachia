---
id: 213
status: "Accepted (#121, lead-delegated)"
owner: "Claude"
---
W57 downloads need no 15-minute grant (#121, supersedes that part of WE14): a download is an authenticated session request that re-checks the requester's current authority every time, so there is no link, token or bearer grant to expire or leak and the artifact never becomes an authorization. Revisit only if downloads must work without a session (for example an e-mailed link). Job completion notifications and the E-Ov2 / Annex VI renderers stay open on #121.
