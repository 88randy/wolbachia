---
id: 77
status: "Accepted (#28)"
owner: "PYROBYTE"
---
Web session state is TanStack Query's `GET /me/` (fresh 60 s, refetched on window focus and on every guarded navigation after that), not a custom auth context. Route guards are `beforeLoad` on a pathless authenticated layout: no session goes to `/login?redirect=<internal path>`, no active organization goes to `/select-organization`, a missing permission renders the "no permission" state inside the shell. `redirect` is only ever resolved through `safeRedirect` (internal paths, never `/login`)
