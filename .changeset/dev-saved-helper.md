---
"@relkit/cli": patch
---

Fixed: on Bun 1.3.14 and later, `relkit dev` could miss a change to a helper file, one your functions import, saved while it started, and run the old version until your next save.
