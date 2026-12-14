---
"@relkit/cli": minor
---

The `@relkit/cli/editor` plugin follows names: go to definition on any string typed from `Relkit.Names` opens the descriptor's export, and rename on a name renames its `id` or export and every reference. Renaming a descriptor file whose name is its word updates its export and references. A durable kind, a word that comes from the file name and a word that needs two spellings are refused with the `relkit rename` command to run. Deprecated forms show at their place with `relkit check`'s code and replacement, and an unknown name gets a note while a descriptor file is newer than the generated registry. Every error stays the compiler's own.
