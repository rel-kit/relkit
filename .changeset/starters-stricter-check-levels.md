---
"create-relkit": minor
---

New: a new project fails `relkit check` on more mistakes. The starters set `nameCollision`, `dependencyUnused`, `handleInHandler` and `handleOutsideStartup` to `"error"` in `relkit.config.ts`, beside `deprecated: "error"`. An existing project keeps its levels. [Check levels](https://relkit.dev/docs/operate/cli/check#check-levels)
