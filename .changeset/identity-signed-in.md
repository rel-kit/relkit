---
"relkit": minor
"@relkit/client": minor
---

The client identity document has a new optional field, `signedIn`: whether the request had a session. `usePush` reads it when the application passes no `identityKey`. A resolver of your own may set it; without that RelKit fills it in. `useRelkitClient()` also returns the `baseUrl` the provider uses.
