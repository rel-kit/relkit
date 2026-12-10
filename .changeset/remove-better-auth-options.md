---
"@relkit/better-auth": minor
---

Breaking: `defineBetterAuthService` no longer takes Better Auth options, the form deprecated since 0.9.0 with `RELKIT_DEPRECATED_BETTER_AUTH_OPTIONS`. It takes the instance `betterAuth()` returns, as `{ auth }`, and throws a `TypeError` for anything else; `relkit migrate` moves the options into a Better Auth file. Before: `defineBetterAuthService({ emailAndPassword: { enabled: true } })` After: `export const auth = betterAuth({ emailAndPassword: { enabled: true } }); export default defineBetterAuthService({ auth });`
