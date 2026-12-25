---
"@relkit/cli": patch
---

`relkit add` prints its next steps in the order you run them: the install first, and `relkit auth generate` before the migration that needs it. When it skips the check, `Verification: skipped` now says why.
