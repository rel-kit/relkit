---
"@relkit/cli": patch
---

Changed: `relkit add auth` and `relkit build` no longer write an `@better-fetch/fetch` override into `package.json`. Better Auth 1.7.7 pins `@better-fetch/fetch` 1.3.2 itself, so Bun and pnpm resolve one copy without it. You can delete the `overrides` and `pnpm.overrides` entry from an existing project.
