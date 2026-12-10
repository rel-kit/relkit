---
"@relkit/cli": patch
---

Fixed: `relkit dev` picks up a change to the project's `tsconfig*.json`, `jsconfig.json`, `package.json` or `bunfig.toml`. Before, a path alias added there, such as `paths: { "@hello/*": ["./src/services/hello/*"] }` in a file the `tsconfig.json` extends, failed with `RELKIT_EVALUATOR_IMPORT_FAILED` until `relkit dev` was restarted, because the evaluator kept the Bun process that had read the old files. It now starts a new one when any of them changes.
