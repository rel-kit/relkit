---
"relkit": minor
"@relkit/testing": minor
---

Labs: `invokeFunction` takes `props`, and `createTestApplication` takes `props` and `hooks`, each keyed by service name, for a package's own exported services and for an application's imports. A hook is also replaced through `clients.hooks`. Props a test gives are validated against the export's schema; without them, a package's tests use its `dev` values. [Testing](https://relkit.dev/docs/operate/testing)
