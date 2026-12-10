---
"@relkit/better-auth": patch
"@relkit/cli": patch
"create-relkit": patch
---

Changed: `@cloudflare/workers-types` is no longer an optional peer of `@relkit/better-auth`, and `relkit add auth` no longer adds it to `devDependencies`. Better Auth 1.7.7 declares its own D1 types, so an auth project typechecks without it. Remove it from an existing project if nothing else uses it.
