---
"@relkit/testing": minor
---

New: `createTestHttpListener` and `testApp.http.listen()` work on Node, on a `node:http` server, with the same handle and close behaviour as on Bun. The type of the handle's `server` is unchanged for Bun projects, `Bun.Server<undefined>`; in a project without Bun's types, such as an npm or pnpm project on Node, it is the `node:http` `Server`.
