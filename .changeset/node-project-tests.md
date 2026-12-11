---
"create-relkit": minor
---

New: a project created with `--package-manager npm` or `pnpm` runs its tests with Vitest on Node, so `npm run test` works with no Bun installed. Its test scripts run `vitest run`, its test files import from `vitest` instead of `bun:test`, `@types/node` and `vitest` replace `@types/bun`, a `vitest.config.ts` resolves the `@app/*` alias, and npm projects pin `vitest` in `overrides`, without which npm 10 (Node 22's) fails to install. Bun projects keep `bun test`.
