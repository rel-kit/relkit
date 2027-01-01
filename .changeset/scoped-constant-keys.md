---
"relkit": minor
"@relkit/cli": minor
"create-relkit": patch
---

New: two constants can have the same key. `constants: ["orders.limits"]` reads the values of that constant only, so `constants.orders.limits.maxItems` and `constants.billing.limits.maxItems` are two values. A flat read such as `constants.maxItems` works as before for a key that one constant has. For a shared key it is a type error, and fails with `RELKIT_DUPLICATE_CONSTANT`. Before, an application with a shared key did not start. [Constants and prompts](https://relkit.dev/docs/build/services/context-values#read-a-constant) The app skill in new projects says so too.
