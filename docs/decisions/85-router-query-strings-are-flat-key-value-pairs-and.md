---
id: 85
status: "Accepted (#29)"
owner: "PYROBYTE"
---
Router query strings are flat `key=value` pairs and every value is a string (`router/flat-search.ts`, set as `parseSearch` and `stringifySearch` of the app router), not TanStack Router's JSON-based default, which turns `?code=1e3` into the number 1000 and writes strings that look like JSON with quotes. Filters keep exactly what the user typed and the URLs stay readable (`?status=open&ordering=-created_at&page=2`). Two limits, on purpose: a repeated key keeps the last value (no multi-select filters yet), and objects and arrays are not supported (ADR 0001: keep filters flat; writing one throws in development and tests and is logged in production). List routes declare `validateSearch: tableSearchSchema` so a `<Link search>` to a filtered list is typed
