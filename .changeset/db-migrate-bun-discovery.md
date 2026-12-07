---
"@relkit/cli": patch
---

`relkit db migrate` passes the migration classes it already loaded to the migrator instead of letting it search the folder, so it works on Bun in an application's own install, such as the build stage of a `relkit docker` image.
