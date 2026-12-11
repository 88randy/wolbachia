---
id: 204
status: "Accepted (delegated [PENDING] SA04/SA07/WE17)"
owner: "Backend implementer"
---
Auth policy gaps (#125, MFA out per 198). (a) Absolute device-session maximum: `AUTH_REFRESH_ABSOLUTE_TTL_DAYS` (default 90, must be >= idle TTL); each issued pair expires at `min(now + idle TTL, DeviceSession.created_at + absolute TTL)`, so rotation never extends it and no schema change is needed (`created_at` is the initial login). (b) Web stays a fixed 12 h session (`SESSION_SAVE_EVERY_REQUEST` false); there is no keep-alive endpoint; `GET /me/` returns `auth_policy.web_session_seconds` so the UI never invents idle copy. (c) Correlation id: `core.correlation.CorrelationIdMiddleware` sets a server-generated 32-hex `X-Correlation-ID` on every response (client-supplied values ignored, never in the body) and logs it on unhandled errors.
