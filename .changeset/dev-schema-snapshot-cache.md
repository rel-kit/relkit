---
"@relkit/cli": patch
---

A save in `relkit dev` validates the JSON Schema projections of only the schemas that changed. The check reuses its verdict for a schema snapshot whose content hash it has already seen, so unchanged functions skip that work.
