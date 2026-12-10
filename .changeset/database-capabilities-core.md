---
"relkit": minor
"@relkit/client": minor
"@relkit/postgres": minor
"@relkit/mysql": minor
"@relkit/mongodb": minor
---

Database filters, read replicas, views, and entity hooks with the audit trail move from Labs to Core: they follow the stability policy, and their declarations no longer carry `@experimental`. What Core covers, and on which database:

- **Filters** (`filters` on an entity, `enabled`, `database.withFilters`, a read's `filters`): applied to every read and to the key and bulk writes, on SQLite, Postgres, MySQL and MongoDB. A filter with params fails closed when its params are missing.
- **Read replicas** (`replicas`, `replicaWaitMs`, `databaseAccess: "read"`, `consistency`, the signed causal token and `RELKIT_CAUSAL_SECRET`): on Postgres, MySQL (`gtid_mode=ON`) and MongoDB (one secondary per URL). `replicas` on a `sqlite()` entry is a type error.
- **Views** (`defineView` with `kind`: `virtual`, `view` or `materialized`): `virtual` and `view` on SQLite, Postgres and MySQL; `materialized` on Postgres only. Any other combination, and any view on `mongo()`, fails at start with `RELKIT_DB_VIEW_DIALECT`.
- **Entity hooks and the audit trail** (`hooks`, `audit: true`, the `relkit_audit_records` table with its `key`): on all four databases, on Bun's and on Node's driver. Bulk inserts and bulk writes run no hook and record no audit entry.

Each row has a test on every database that offers it, and the coverage check fails when one loses its test.
