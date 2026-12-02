---
"@relkit/testing": minor
---

`createTestApplication` works on Node 22 and Node 24: it reads, resolves and imports the application's TypeScript sources with the CLI's Node hooks, and the package declares its Node range. `createTestHttpListener` still needs Bun.
