---
"relkit": minor
---

Breaking: a function that only reads says so with `databaseAccess: "read"` in place of `database: "read"`. Everywhere else `database` names a database (`context.database`, the `database` entry), and `access` is already a function's authorization rule. `consistency` is unchanged and is valid only with `databaseAccess: "read"`. The function node of the generated graph carries `databaseAccess` too, so rebuild with `relkit build`. Before: `defineFunction({ id: "orders.list", database: "read", consistency: "eventual", handler })` After: `defineFunction({ id: "orders.list", databaseAccess: "read", consistency: "eventual", handler })`
