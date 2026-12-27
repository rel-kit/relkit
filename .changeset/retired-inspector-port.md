---
"@relkit/cli": patch
---

`relkit dev --help` and `relkit doctor --help` no longer list the retired `--inspector-port`. Using it still explains what to use instead, and `relkit dev` now reports it as `RELKIT_DEV_USAGE` with exit code 2 instead of an internal error.
