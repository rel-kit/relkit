---
"@relkit/cli": minor
"relkit": minor
---

`relkit check`, `relkit build` and `relkit dev` keep the last check in `.relkit/cache` and reuse it when nothing the check reads has changed: no module is evaluated, and any generated file that differs or is missing is written back. The type-check still runs. A hit prints `cache  hit, N files unchanged`; `--json` output is unchanged. `--no-cache` ignores the stored result for one run, and `relkit cache clear` deletes `.relkit/cache`. The cache stores the names of the environment variables the configuration read and one digest of their values, never the values. `relkit` and `@relkit/cli` now ship a `dist/build-id` file, so a rebuilt linked checkout counts as a change. [Reuse the last check](https://relkit.dev/docs/operate/cli#cache)
