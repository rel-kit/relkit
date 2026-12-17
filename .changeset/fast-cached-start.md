---
"@relkit/cli": minor
"relkit": minor
---

`relkit dev` starts faster when nothing changed since the last start. It reuses the stored check and the generated server kept in `.relkit/cache/generation`, starts the server process while the CLI loads and checks, and starts the check worker after `Ready`; a save made before the worker is up waits for it. The CLI loads only the code of the command that runs, so `relkit --version` takes about half the time. The development type-check keeps its state in `.relkit/cache/typecheck` unless `tsconfig.json` sets `incremental` or `composite`. `--timings` adds the `load the command` stage. The runtime's log redaction reuses its key checks, so each logged request costs less. The generated server checks its graph once instead of twice while it starts, and `relkit` loads only the Effect modules it uses. [Run the development server](https://relkit.dev/docs/operate/local-development#cached-start)
