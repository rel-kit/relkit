---
"create-relkit": minor
---

Breaking: the dependency-patch mechanism and the Drizzle patch, its pins and its catalog rows are removed; created projects carry no `patches` field. Before: `"patchedDependencies": { "drizzle-orm@…": "patches/drizzle-orm.patch" }` After: `"patchedDependencies": {}`
