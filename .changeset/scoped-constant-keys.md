---
"relkit": minor
"@relkit/cli": minor
"create-relkit": patch
---

New: two constants can have the same key. List `orders.limits` and `billing.limits` under `constants`, and each `maxItems` has its own value. A flat read such as `context.constants.maxItems` works as before for a key that one constant has. For a shared key it is a type error, and fails with `RELKIT_DUPLICATE_CONSTANT`. Before, an application with a shared key did not start. [Constants and prompts](https://relkit.dev/docs/build/services/context-values#read-a-constant) `createApplicationContextResolverEffect` no longer fails when it is created. The app skill in new projects says so too.
