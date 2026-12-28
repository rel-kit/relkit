---
"create-relkit": minor
---

Fixed: the `relkit` skill in new projects covers emails and PDFs, notifications, exported and imported services, the React client, event consumers and webhooks, each with a quick reference built from its docs pages. Its upgrade steps name `relkit migrate`, Bun 1.4.1 and Better Auth 1.7.32. [Coding agents](https://relkit.dev/docs/learn/coding-agents)

New: a new project fails `relkit check` on more mistakes. The starters set `nameCollision`, `dependencyUnused`, `handleInHandler` and `handleOutsideStartup` to `"error"` and `unusedErrors` to `"warn"` in `relkit.config.ts`, beside `deprecated: "error"`. An existing project keeps its levels. The `relkit` skill asks ten design questions before an edit and lists what `relkit check` enforces. [Check levels](https://relkit.dev/docs/operate/cli/check#check-levels)
