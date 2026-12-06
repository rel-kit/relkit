---
"@relkit/cli": minor
---

`relkit check` and `relkit dev` fail with `RELKIT_AUTH_ENTITIES_STALE` when the Better Auth config enables a plugin, table or field that the generated `auth.entities.ts` lacks, or no longer has one it holds. The message lists what is missing and the command to run, `relkit auth generate`. An application without both a Better Auth config and a `relkit/database` service starts no extra process.
