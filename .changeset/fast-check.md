---
"@relkit/cli": minor
---

`relkit check` on a project unchanged since its last passing check runs in one process: no evaluator, no compiler, no stage processes. It guesses "unchanged" from file sizes and modified times kept in `.relkit/cache/check-stamps.json`, then looks the check up by hash as before; a wrong guess hands the check to the usual stages, and `--timings` shows `check: look up the cache`. On a changed project the last stage, which publishes the result, now runs in the process that started the check, after the compiler has exited. [Reuse the last check](https://relkit.dev/docs/operate/cli#cache)
