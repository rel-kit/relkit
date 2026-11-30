---
"@relkit/cli": patch
---

`relkit check`, `relkit add` and the other commands that load your source files no longer fail with `RELKIT_EVALUATOR_TIMEOUT` when the first, cold load of a fresh install takes longer than 10 seconds on a busy machine. A load that times out is retried once with 30 seconds; a module whose top-level `await` never settles still fails, and the message names both limits.
