---
"@relkit/cli": patch
---

`relkit add auth` works in a new application, and `relkit add notification` in one that already has migrations. Both keep their files and print `Verification: skipped`, then the commands that finish the setup.
