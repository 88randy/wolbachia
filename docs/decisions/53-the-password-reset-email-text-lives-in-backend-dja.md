---
id: 53
status: "Accepted (#4); email provider [PENDING]"
owner: "PYROBYTE"
---
The password reset email text lives in backend Django templates per locale (es-MX default, en). Documented exception to "the API returns no user-facing text": an email is not an API response. Production requires `EMAIL_URL`, `DEFAULT_FROM_EMAIL` and `WEB_BASE_URL`
