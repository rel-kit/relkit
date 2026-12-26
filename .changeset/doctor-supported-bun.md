---
"@relkit/cli": patch
---

Fixed: `relkit doctor` compares the running Bun with the versions RelKit supports, 1.3.10 or later, instead of the app's `packageManager` or `engines.bun`. An app pinned to a newer Bun no longer fails on a Bun RelKit supports, and a Bun that is too old no longer passes because the app pins it.
