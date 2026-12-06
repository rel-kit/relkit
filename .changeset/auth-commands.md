---
"@relkit/cli": minor
---

Add `relkit add auth <plugin>`, `relkit auth generate` and `relkit remove auth <plugin>`. Each edits or reads the Better Auth config, regenerates `entities/auth.entities.ts` in the `relkit/database` service (registering `authEntities` there the first time) and creates one migration; none applies it. The migration `remove auth` writes drops tables and is never applied for you. A package that exports only a `default` condition, such as `better-auth/db`, now loads in the database workers.
