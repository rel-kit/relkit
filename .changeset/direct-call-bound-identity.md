---
"relkit": patch
---

A function that calls a declared function dependency no longer fails with `RELKIT_UNEXPECTED_DEFECT` when the dependency has no authored `id` and an application has already bound its identity in the same process. This happened in `bun test` when a test file that creates the application with `createTestApplication` ran before a test that calls the same function with `invokeFunction`: the call compared the descriptor's own `unbound.*` id with its bound identity and rejected it as "targets the wrong function". The call now compares the bound identity.
