---
"@relkit/testing": minor
---

New: `createTestHttpListener` and `testApp.http.listen()` work on Node, on a `node:http` server, with the same handle and close behaviour as on Bun. The handle's `server` is a Bun server on Bun and a `node:http` `Server` on Node.
