---
"relkit": minor
---

Breaking: `defineView` takes `kind: "virtual" | "view" | "materialized"` in place of the `view` option, so the three kinds are spelled the same way. Without `kind` a view is virtual, as before. The type `ViewKind` is exported from `relkit/database`. Before: `defineView("CustomerTotal", fields, { query, view: { materialized: true } })` After: `defineView("CustomerTotal", fields, { query, kind: "materialized" })`
