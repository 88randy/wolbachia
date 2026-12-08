# Proposed addition to #146 (not published)

Proposed comment for #146 (dedicated-device provisioning and safe internal upgrades). The flows map found that the update channel does not exist anywhere yet, and a few device-management gaps that belong to provisioning. Note: #146 lists "backend handlers, web administration" as out of scope and depends on B-29 for the manifest endpoint; the first item needs that backend endpoint and a W67 section, so either #146 widens its scope or the item names B-29 explicitly. Gap IDs link to the flow file with the evidence.

- [ ] FLD-24-G1, ADM-05-G1, FLD-25-G3: published and minimum app version, release notes, APK storage and authorized download endpoint; W67 section to publish them; the phone checks for updates (P31 stops saying "unavailable") and blocks or warns below the minimum (owner decides block vs warn). [FLD-24](../fld-24-app-update.md), [ADM-05](../adm-05-phones.md), [FLD-25](../fld-25-phone-settings.md)
- [ ] FLD-24-G2: signed release build in CI (today `assembleDebug` only), versionCode per build, signing key custody outside the repo (owner names the key holder). [FLD-24](../fld-24-app-update.md)
- [ ] FLD-24-G3: report `app_version` on refresh or sync, not only at login, so W67 does not show a stale version. [FLD-24](../fld-24-app-update.md)
- [ ] ACC-03-G3, FLD-24-G4: the phone sends a device label (or serial) at login, so W67 can name it. [ACC-03](../acc-03-phone-sign-in.md)
- [ ] ACC-05-G1: block a lost device from the web (W67 or W49 calls `POST /devices/{id}/revoke/`), so the same phone cannot sign in again. [ACC-05](../acc-05-lost-phone.md)
- [ ] ACC-03-G1: provisioning procedure "replace the temporary password on the web before the first phone sign-in", or handle `must_change_password` on P1. [ACC-03](../acc-03-phone-sign-in.md)
