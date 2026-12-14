---
"relkit": minor
"@relkit/cli": minor
---

`check` in `defineApp` takes a level per rule, `"off"`, `"warn"` or `"error"`: `deprecated`, `idFormat`, `nameCollision`, `unusedErrors`, `dependencyUnused`, `handleInHandler` and `handleOutsideStartup`. `unusedErrors: true` still works as `"warn"` and warns `RELKIT_DEPRECATED_CHECK_BOOLEAN`; `relkit migrate` rewrites it. Rule `check-levels`. [Migration](https://relkit.dev/guides/upgrade/relkit-1-3#check-levels)
