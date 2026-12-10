---
"relkit": minor
---

Breaking: a service refuses to open, and its migrations refuse to run, when its entry's database cannot hold one of its entities. Any view on a `mongo()` entry and a `materialized` view on a `sqlite()` or `mysql()` entry fail with `RELKIT_DB_VIEW_DIALECT`; a view beside an entity with an ObjectId key is also a type error. Before, a materialized view failed in `relkit db migrate` with the ORM's "Not supported by given driver", and a view on MongoDB read an empty collection without an error. In a service with an audited entity, an entity named `AuditRecord` or on the table `relkit_audit_records` fails with `RELKIT_DB_AUDIT_NAME`. Before: `defineView("Daily", fields, { query, kind: "materialized" })` in a service of `sqlite()` After: `defineView("Daily", fields, { query, kind: "view" })`, or the materialized view in a service of a `postgres()` entry.
