---
"@relkit/cli": patch
---

`relkit check` on Bun reports the error and the file of a module that throws while it is loaded when several files import it, instead of `RELKIT_EVALUATOR_PROTOCOL_INVALID`.
