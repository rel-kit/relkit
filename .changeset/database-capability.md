---
"relkit": minor
"@relkit/cli": minor
"@relkit/drizzle": minor
"@relkit/testing": minor
---

The graph capability of a database service is `database`, for the service of `relkit/database` (with its entities) and for the Drizzle service until it is removed (with its tables); `relkit build` and `relkit check` read it, and the graph holds no ORM object. Before: `capability.kind === "drizzle"` After: `capability.kind === "database"`.
