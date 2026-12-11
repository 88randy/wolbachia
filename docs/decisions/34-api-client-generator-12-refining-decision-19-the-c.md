---
id: 34
status: "Accepted (2026-11-03)"
owner: "PYROBYTE"
---
API client generator (#12), refining decision 19: the client exposes typed `client.GET(path)` calls (`openapi-fetch`) instead of hand-written per-endpoint functions; web wraps them in `queryOptions`, mobile calls them directly. `openapi-typescript` (dev, types only) + `openapi-fetch` (runtime, ~3 kB gzip with our wrapper, works in Metro and Vite, middleware for auth). The package exports `createApiClient`, `unwrap` and `ApiError`, no per-endpoint functions and no hooks. `openapi-typescript` declares peer `typescript` `^5`, so npm installs a private TypeScript 5 inside `packages/api-client` for the generator only (exception to #27: the package itself is still type-checked with the root 6.0.3). Rejected: `orval` (more generated runtime), `@hey-api/openapi-ts` (0.x)
