---
"relkit": minor
---

Labs: a function with `database: "read"` reads from a replica of its database entry and cannot write, in its context type and at run time (`RELKIT_DB_READ_ONLY`). Read-your-writes is causal: a write's commit records the primary's position (Postgres WAL LSN, MySQL GTID set, MongoDB operation time) in a causal token, returned in the `relkit-causal-token` header and the `relkit_causal` cookie, and a read function uses a replica only once it has replayed past it. `consistency: "eventual"` opts out. Each read records `relkit.database.target` and its reason. The guide is at `/docs/modules/database/read-replicas`.
