---
"@relkit/postgres": minor
---

Breaking: the `./drizzle` export is removed; `outbox(database)` from the package root writes in the invocation's transaction. Before: `import { outbox } from "@relkit/postgres/drizzle"` After: `import { outbox } from "@relkit/postgres"`
