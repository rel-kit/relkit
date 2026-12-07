---
"@relkit/testing": minor
---

Breaking: the `./drizzle` export and the Drizzle test services are removed; `createTestApplication` from the package root runs `relkit/database` services on a test database. Before: `import { createTestApplication } from "@relkit/testing/drizzle"` After: `import { createTestApplication } from "@relkit/testing"`
