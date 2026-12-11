---
id: 29
status: "Accepted (Phase 0)"
owner: "PYROBYTE"
---
Shared packages (`packages/tokens`, `packages/i18n`) are consumed as TypeScript source (`main` / `exports` point to `src/index.ts`, no build step); `packages/tokens` generates `dist/tokens.css` on demand (`build:css`)
