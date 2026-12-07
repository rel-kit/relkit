---
"@relkit/better-auth": minor
---

Breaking: the `./drizzle` export and the Drizzle runtime are removed; `activateBetterAuthService`, `generateBetterAuthOpenApi`, `resolveBetterAuthAccess` and `relkitAuthDatabase` are exported from the package root on `relkit/database`. Before: `import { relkitAuthDatabase } from "@relkit/better-auth/drizzle"` After: `import { relkitAuthDatabase } from "@relkit/better-auth"`
