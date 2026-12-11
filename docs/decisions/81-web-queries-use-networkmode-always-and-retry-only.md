---
id: 81
status: "Accepted (#28)"
owner: "PYROBYTE"
---
Web queries use `networkMode: "always"` and retry only network failures and 5xx (twice): the browser's online flag is a hint, and the default would leave a request paused forever when it says offline. Sign-in and reset screens read `result.error` and `Retry-After` directly instead of `unwrap`, and show the lockout wait in minutes without ever saying whether the account exists
