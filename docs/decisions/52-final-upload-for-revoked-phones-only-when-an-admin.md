---
id: 52
status: "Accepted (#4); duration [PENDING client]"
owner: "PYROBYTE / Client"
---
Final upload for revoked phones: only when an administrator revokes with an explicit `allow_final_upload: true` (default false), for `admin_revoke` or `device_revoked`, one upload within `AUTH_REVOKED_FINAL_UPLOAD_HOURS` (default 72, 0 disables). Never for `refresh_reuse`, `password_changed`, `logout`, `superseded`, `membership_inactive` or `user_deactivated`. Views get it from `FinalUploadMixin`, which spends it in the request transaction; #5 marks those events `in_review`. A password change withdraws pending final uploads. The window ignores access expiry (the phone may have been offline)
