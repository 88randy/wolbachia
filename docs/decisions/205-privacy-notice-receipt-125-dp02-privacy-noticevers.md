---
id: 205
status: "Accepted (delegated [PENDING] DP02/WE16)"
owner: "Backend implementer"
---
Privacy notice receipt (#125, DP02). `privacy.NoticeVersion` (org, version, locale, effective_from, body, optional `purposes`) and `privacy.NoticeReceipt` (user, notice, channel, `consents` map) are insert-only (DB trigger). `GET /privacy-notice/` and `POST /privacy-notice/acknowledgments/` serve any active member of the resolved organization (never a body/URL organization); the receipt is idempotent per user and version, consent to optional purposes is stored apart and may be all false, and refusing never blocks work access. A stale version is `409 privacy_notice_outdated`, an unlisted purpose `400 privacy_notice_purpose_unknown`, no configured notice `404 privacy_notice_not_configured`. `GET /me/` adds `notice {version, acknowledged}` (null when none), `support {contact, work_phone}` (organization business contact, WE16) and `auth_policy`. Publishing versions has no admin API yet (seed/shell); gating personal collection on the receipt belongs to the owning workflows.
