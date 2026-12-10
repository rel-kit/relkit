---
"create-relkit": minor
"@relkit/cli": minor
---

New: generated apps include an `AGENTS.md` with a short RelKit block that tells coding agents to read the docs for the installed version in `node_modules/relkit/docs`, run the `check` script after each change and follow the docs URL of a `RELKIT_*` error. Pass `--no-agents` to `create-relkit` or `relkit create` to leave it out.
