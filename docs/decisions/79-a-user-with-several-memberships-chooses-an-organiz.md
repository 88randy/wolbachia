---
id: 79
status: "Accepted (#28)"
owner: "PYROBYTE"
---
A user with several memberships chooses an organization on a minimal screen that is not in the design (built with the sign-in layout and tokens). The slug lives in memory and `localStorage` (`wolbachia.organization`), travels only as `X-Organization`, is dropped when the server refuses it (`/me/` retried once without it) and is cleared on sign-out. Choosing one clears the previous organization's cache and refetches `/me/`
