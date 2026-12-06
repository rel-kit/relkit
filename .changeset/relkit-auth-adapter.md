---
"@relkit/better-auth": minor
---

Better Auth runs on a `relkit/database` service through RelKit's own adapter, built on `createAdapterFactory`: inside a function its calls use the invocation's session and follow its transaction, and a request to the `/api/auth` mount gets a session of its own where each write commits on its own. The adapter registers Better Auth's schema check, so a table or column the database lacks fails activation with `RELKIT_AUTH_SCHEMA_MISMATCH`, whose message then points at `relkit auth generate` and `relkit db migrate up`. The Drizzle adapter stays beside it for now.
