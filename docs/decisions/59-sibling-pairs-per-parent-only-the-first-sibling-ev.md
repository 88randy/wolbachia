---
id: 59
status: "Accepted (#4)"
owner: "PYROBYTE"
---
Sibling pairs: per parent only the first sibling ever used is valid; using or refreshing another one revokes the session (`refresh_reuse`); at most 3 children per parent, a further duplicate is refused with `429 throttled` (`Retry-After` until the grace window closes) and does not revoke; siblings are claimed under the user, session and parent locks, with no lock-free shortcut. Logout and the final upload need the current pair (expiry is tolerated). Supersedes the "every pair in the window stays valid" part of decision 48
