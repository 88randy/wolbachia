---
id: 51
status: "Accepted (#4); thresholds, an absolute session maximum (90 days?) and web 2FA [PENDING client]"
owner: "PYROBYTE / Client"
---
Login lockout, rate limits and token lifetimes are global env settings, not organization rule parameters: the organization is unknown before authentication. Defaults 5 failures / 15 min, access 15 min, refresh 30 days idle. Per username + address, so nobody can lock a user out from elsewhere
