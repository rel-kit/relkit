---
"relkit": minor
"@relkit/cli": minor
---

Labs: the members of an imported service have the types of the package. `context.functions.payments.charge(input)` now reports a wrong input, a listed hook, cache, task or event is typed from its schemas, and a hook may call a function that uses the import. Build the package again with this version of `relkit build` for its members to be typed; one built earlier still type-checks. A `service.ts` that imports the package's export by a default or a namespace import is typed the same way. See [Import a service](https://relkit.dev/docs/build/services/import).
