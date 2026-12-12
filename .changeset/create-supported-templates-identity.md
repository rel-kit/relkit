---
"create-relkit": patch
---

Fixed: `supportedCreateTemplates(options, identity)` compares each recorded template under its own template identity, so an explicit identity lists every tested template instead of only the one it names.
