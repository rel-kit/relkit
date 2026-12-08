# Docs notes

The docs site (`apps/docs`) is being rewritten in another session ("Docs Rewrite"). This change does not write or rewrite any page there. Every docs update it needs is listed here instead, so it can be written into the new docs later.

## The rule for this change

- No new page, no rewritten prose and no new example in `apps/docs`.
- One exception: an edit that a repository check forces, kept as small as the check allows. For example a renamed option inside an example that is type-checked, the Labs flag of a guide when its feature moves to Core, or a generated file. Each such edit is listed under "Forced edits" below with its file, so the rewrite can carry it over.
- Outside `apps/docs` this change edits as planned: `README.md`, `AGENTS.md`, `CHANGELOG.md`, `docs/dependencies.md` and `docs/adr/0010-mikroorm-database-module.md`.
- A task that lands something the docs must say adds its line here in the same commit, with the exact names and behaviour as built.

## Updates to write in the new docs

Status is `pending` until the code is merged, then `ready` with the final names.

### New pages

| Page | What it must say | From | Status |
| --- | --- | --- | --- |
| Query builder guide | `queryBuilder(database, Entity)` from `relkit/database`; each method and aggregate helper with an example; `join` takes a declared relation; it runs in the invocation's transaction; enabled filters apply and fail closed with `RELKIT_DB_FILTER_PARAMS`; it is read-only; not available on MongoDB, because MikroORM has no query builder there; when a repository is the better choice. The method list is the table the owner approves in task 3.4. | D13 | pending |

### Filters guide

| What it must say | From | Status |
| --- | --- | --- |
| The feature is Core, without a Labs badge. | D8 | pending |
| `enabled: true` replaces `default: true` on a filter. | surface review 7 | pending |
| Filter params are typed: a wrong filter name or param does not compile in `withFilters` or a read's `filters`. | surface review 3 | pending |
| What a filter does not reach: inserts, the insert and key match of `upsert`, `database.query` and the bulk methods. The query builder is filtered. | D1 | pending |
| Which databases offer it. | D4 | pending |

### Read replicas guide

| What it must say | From | Status |
| --- | --- | --- |
| The feature is Core, without a Labs badge. | D8 | pending |
| `access: "read"` replaces `database: "read"` on a function. | surface review 1 | pending |
| The causal token is signed. `RELKIT_CAUSAL_SECRET` is required in production when replicas are declared, and the server refuses to start without it; development needs none. How to rotate the key: the previous key is still accepted. | D3 | pending |
| A token the server did not sign, or of an unknown version, counts as no token. Tokens issued by `0.13` are ignored after the upgrade. | D3 | pending |
| The span attribute is `relkit.database.target_reason`, with its six values. | surface review 6 | pending |
| MySQL needs `gtid_mode=ON`; MongoDB takes one secondary per URL; SQLite has no replicas. | D4 | pending |

### Views guide

| What it must say | From | Status |
| --- | --- | --- |
| The feature is Core, without a Labs badge. | D8 | pending |
| `kind: "virtual" \| "view" \| "materialized"` replaces `view: true` and `view: { materialized: true }`. | surface review 2 | pending |
| Which kinds each database offers: SQLite and MySQL `virtual` and `view`, Postgres all three, MongoDB none. A kind a database does not offer is an error before the server serves a request. | D4, task 1.4 | pending |

### Hooks and audit guide

| What it must say | From | Status |
| --- | --- | --- |
| The feature is Core, without a Labs badge. | D8 | pending |
| Hook arguments are typed from the entity. | surface review 4 | pending |
| The table is `relkit_audit_records`. | surface review 5 | pending |
| An audit record holds `key`, the primary key of the row, also when the write selects the row by another unique field. It holds no other value. Records of `0.13.1` have an empty key. | D3 | pending |
| A release that changes the audit columns says so in its changelog, and the application's next generated migration carries it. | D3 | pending |
| What runs no hook and writes no audit record: `database.query` and the bulk methods. | D1 | pending |

### Models guide and API reference

| What it must say | From | Status |
| --- | --- | --- |
| `relkit/database/advanced`, `entityManager` and `orm` are removed. Use the query builder for joins, grouping and aggregates, and `database.query` with `sql` for anything else. Remove every mention and example. | D12, decision 13 | pending |
| The error page of `RELKIT_DB_QUERY_DIALECT` no longer points at `relkit/database/advanced`: on MongoDB the repositories are the only way. `models.mdx` lines 100 to 101 point at `entityManager(database)` today. | task 1.6 | pending |
| Migration files extend the `Migration` of `relkit/database/migrations`, a class RelKit declares; list its members. | D12 | pending |
| A database error reaches a handler as a RelKit error with a `RELKIT_DB_*` code. | D12 | pending |
| An application never installs, imports or upgrades MikroORM; a new MikroORM version arrives in an ordinary RelKit release. | D12 | pending |

### Maturity, versioning and roadmap pages

| What it must say | From | Status |
| --- | --- | --- |
| Maturity: filters, read replicas, views, and hooks with the audit trail are Core. | D8 | pending |
| Versioning: RelKit is at 1.0, with the release date in place of the target date; the policy in the present tense; the criteria table kept as the record of what was measured. | D9 | pending |
| Versioning: every deprecated API was removed in `1.0.0`: the three behind a `RELKIT_DEPRECATED_*` code, `z` of `relkit/schema`, and the Inspector's `dropped` and `producerDropped`. | decision 5 | pending |
| Roadmap: remove "What RelKit will not do before 1.0"; a new feature area starts in Labs. | D9 | pending |
| Telemetry reference: `relkit.database.target`, `relkit.database.target_reason`, `relkit.database.replica`, `relkit.database.hook` and `relkit.database.entity`. | D3 | pending |

## Forced edits

Edits this change made in `apps/docs` because a check failed without them. Empty until the work starts.

| File | Edit | Check that forced it |
| --- | --- | --- |
