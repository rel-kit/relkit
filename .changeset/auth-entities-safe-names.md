---
"@relkit/cli": patch
---

`relkit auth generate` fails with `RELKIT_AUTH_FIELD_UNSUPPORTED` when a Better Auth model key or field name is not a TypeScript identifier, and escapes every string it writes into `auth.entities.ts`.
