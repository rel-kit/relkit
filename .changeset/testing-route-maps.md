---
"@relkit/testing": patch
---

`createTestApplication` loads a raw entry of a `defineRoutes` map under any method, not only `ALL`, and answers a declared error that a function lists by name, as in `errors: ["orders.notFound"]`, with its declared status instead of `500`.
