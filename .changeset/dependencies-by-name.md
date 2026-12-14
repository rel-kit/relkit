---
"relkit": minor
"@relkit/cli": minor
"@relkit/testing": minor
---

`dependencies` on `defineFunction`, `defineTask` and `defineEventFunction` lists names, such as `cache: ["orders.prices"]`, read at `context.cache.orders.prices`; a name with no dot takes a whole service, and in the list form the default database, constants and prompts are on `context` only when listed (`databases: ["database"]`). `relkit check` reports `RELKIT_DEPENDENCY_PRIVATE` for a name another service does not list, `RELKIT_DEPENDENCY_CYCLE` for functions that list each other in a cycle, and `RELKIT_DEPENDENCY_UNUSED` and `RELKIT_HANDLE_IN_HANDLER` at the levels of `check.dependencyUnused` and `check.handleInHandler`. `invokeFunction` takes the `clients` of a list-form function by kind, service and name, and `relkit rename` renames `dependencies` entries and handler paths. Maps of imported descriptors still work and warn `RELKIT_DEPRECATED_DEPENDENCY_IMPORTS`; `relkit migrate` rewrites them and the `clients` of your tests. Rule `dependencies-by-name`. [Migration](https://relkit.dev/guides/upgrade/relkit-1-3#dependencies-by-name)
