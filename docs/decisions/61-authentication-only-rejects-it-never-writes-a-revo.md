---
id: 61
status: "Accepted (#4)"
owner: "PYROBYTE"
---
Authentication only rejects: it never writes a revocation (a deactivated user's sessions are revoked on refresh and, in #37, on deactivation). `FinalUploadMixin` accepts a revoked session only for `final_upload_methods` (default POST), after authentication and its bookkeeping, and spends the upload in the same transaction as the view
