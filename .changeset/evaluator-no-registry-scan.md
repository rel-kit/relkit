---
"@relkit/cli": patch
---

`relkit check` and `relkit dev` on Bun no longer list every loaded module before each import, which made the first start of a 500-function application about three times slower to evaluate.
