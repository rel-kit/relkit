# Surface review

Every public name of the four capabilities, read from the source on 2026-12-08, with a verdict. This is the table of task 2.1. The owner approved every row on 2026-12-08. A rename ships in `0.14.0` with `Before:` and `After:` in the changelog. After `1.0.0` each one costs a deprecation window and a `relkit migrate` rule.

Seven rows change. The rest keep their name.

## Changes

| # | Today | Proposed | Why | Decision |
| --- | --- | --- | --- | --- |
| 1 | `database: "read"` on a function | `databaseAccess: "read"` | Everywhere else `database` names a database: `context.database`, `context.databases.<name>`, the `database` entry. `database: "read"` reads as a database called "read". The type parameter in the source is already `Access`. The first proposal, `access: "read"`, was dropped: `access` is already a function's authorization rule, so the lead chose `databaseAccess`. | approved |
| 2 | `view: true` and `view: { materialized: true }` on `defineView`; no option means virtual | `kind: "virtual" \| "view" \| "materialized"` | `defineView(..., { view: true })` says nothing, and the three kinds are spelled three different ways. The guide and the type `ViewKind` already use these three words. One option leaves room for a fourth kind. | approved |
| 3 | A filter's `where` callback takes `params: never`, and `withFilters` takes `Record<string, boolean \| object>` | Params typed from the callback; `withFilters` and a read's `filters` check filter names and param shapes | Today `withFilters({ tenant: { organisationId } })`, with a typo, type-checks and fails at run time. Making it strict after 1.0 breaks code that compiles today. | approved |
| 4 | Hook arguments are `Record<string, unknown>` | `data` typed as the entity's insert or update, `row` as its row, `where` as its key | Same reason: a hook that reads `args.row.totl` compiles today. Tightening it after 1.0 is a breaking type change. | approved |
| 5 | Table `audit_records`, entity `AuditRecord` | Table `relkit_audit_records`; entity name kept | An application can already own a table called `audit_records`. RelKit's own names in a shared database should carry its prefix. The table is one day old, so a rename costs nothing now and a data migration later. | approved |

Two smaller ones:

| # | Today | Proposed | Why | Decision |
| --- | --- | --- | --- | --- |
| 6 | Span attribute `relkit.database.target.reason` beside `relkit.database.target` | `relkit.database.target_reason` | OpenTelemetry advises against one attribute name being the prefix of another; some backends drop one of the two. | approved |
| 7 | `default: true` on a filter | `enabled: true` | "default" does not say what it is the default of. `enabled: true` with "a call can turn it off" in the guide reads plainly. Weak preference; `default` is acceptable. | approved |

## Kept

### Filters

| Name | Where an application writes it | Note |
| --- | --- | --- |
| `filters` | Option of `defineEntity` | Matches `indexes` and `uniques` beside it. |
| `where` | Inside a filter | Same word as a read's `where`. |
| `database.withFilters(...)` | In a handler | Returns a database with the params applied. |
| `filters` | Option of `findOne`, `findMany`, `count`, `update`, `delete` | `false` off, `true` on, an object on with params. |
| `RELKIT_DB_FILTER_PARAMS` | Error code | An existing Core code, `RELKIT_DB_FILTER_UNDEFINED`, uses "filter" for a `where` value. Two meanings, one word; not worth a rename. |

### Read replicas

| Name | Where an application writes it | Note |
| --- | --- | --- |
| `replicas` | Option of `postgres()`, `mysql()`, `mongo()` | |
| `replicaWaitMs` | Same | Matches `timeoutMs`, `deadlineMs`, `connectionTimeoutMs`. Maximum 5000. |
| `consistency: "causal" \| "eventual"` | Option of a function | Leaves room for a third value, such as always the primary. |
| `relkit-causal-token` | Request and response header | Other request headers are `x-relkit-*`, response headers `relkit-*`. This one is both; the response form is the better fit. |
| `relkit_causal` | Cookie | |
| `RELKIT_CAUSAL_SECRET` | Environment variable, new with the signed token | Follows `RELKIT_JOBS_CURSOR_SECRET`. |
| `RELKIT_DB_READ_ONLY` | Error code | A read function tried to write. |
| `relkit.database.target` | Span attribute, `primary` or `replica` | |
| `relkit.database.replica` | Span attribute, the replica's name | |
| Reasons `write-function`, `no-replica`, `eventual`, `no-token`, `caught-up`, `replica-behind` | Values of the reason attribute | Part of the promise once documented. |

### Views

| Name | Where an application writes it | Note |
| --- | --- | --- |
| `defineView(name, fields, options)` | Entity file | Same shape as `defineEntity`. |
| `query` | Option | A `sql` statement or text. |
| `reads` | Option, the entities the query reads | Used by the graph. |
| `table`, `columns` | Options | Same as `defineEntity`. |
| `refresh()` | Repository of a materialized view | |

### Hooks and audit

| Name | Where an application writes it | Note |
| --- | --- | --- |
| `hooks` | Option of `defineEntity` | |
| `beforeInsert`, `afterInsert`, `beforeUpdate`, `afterUpdate`, `beforeUpsert`, `afterUpsert`, `beforeDelete`, `afterDelete` | Inside `hooks` | Match the repository's method names. |
| `audit: true` | Option of `defineEntity` | A boolean can later widen to an object without breaking. |
| Columns `id`, `entity`, `action`, `fields`, `actor`, `functionId`, `invocationId`, `at`, and the new `key` | Audit table | `action` is `insert`, `update`, `upsert` or `delete`. |
| `RELKIT_DB_HOOK_FAILED` | Error code | |
| `relkit.database.hook`, `relkit.database.entity` | Span attributes | |

## Names the table missed (task 2.1)

Read from the source on 2026-12-08 by the phase 2 session. Each verdict is recorded in `lead-decisions.md` and is open to the owner's review.

| Name | Where an application meets it | Verdict |
| --- | --- | --- |
| `access` on a function | Already a Core option of `defineFunction`: the authorization rule, `access: { roles, permissions, allow }` | `access: "read"` would give one option two meanings, and a function could not have both a rule and read access. The lead chose `databaseAccess: "read" \| "write"` (decision 8); it is applied. |
| `databaseAccess: "read"` and `consistency` on a function node of the generated graph | `.relkit/generated` and the Inspector | Renamed with the option: the node carries `databaseAccess: "read"`. |
| `view` on a view value, `"virtual" \| "view" \| "materialized"` | `CustomerTotal.view`; it is what makes a repository a view's | Keep. `kind` is taken on the value: every entity has `kind: "entity"`. The option is `kind`, the property stays `view` (decision 9). |
| `view: { kind, reads }` on an entity node of the generated graph | `.relkit/generated` and the Inspector | Keep; it already says `kind`. |
| Types `View`, `ViewOptions`, `ViewRepository` | `relkit/database` | Keep. |
| Type `ViewKind` | Not exported today | Export it from `relkit/database`: it is the type of the new `kind` option (decision 9). |
| Type `EntityFilter` | `relkit/database` | Keep. It gains the entity's filter params with change 3. |
| Type `FilterParams` | `relkit/database`; today `Record<string, boolean \| object>` | Keep the name; it becomes `FilterParams<E>`, the typed params of one entity's filters (decision 10). |
| Type `EntityHooks` | Not exported today | Export it as `EntityHooks<E>` with change 4, so a hook object can be written outside `defineEntity` (decision 10). |
| Span name `relkit.database.hook` | Telemetry; the same text as the attribute | Keep. A span name and an attribute do not collide. |
| Value of `relkit.database.replica`: `<entry>.replicas[<index>]` | Telemetry | Keep; part of the promise once documented. |
| Value of `relkit.database.hook` on a failed write's span: `<Entity>.<hook>` | Telemetry | Keep. |
| Cookie attributes `Path=/; HttpOnly; SameSite=Lax`, and `Secure` on https | Response | Keep. |
| Entity name `AuditRecord` | Not reachable as a repository: an application reads the table with `database.query` | Keep, as approved in row 5. An application's own entity named `AuditRecord` in the same service is not checked by RelKit today; phase 4 can give it a coded error. |
| `RELKIT_CAUSAL_SECRET_PREVIOUS` | Environment variable, new with the signed token (task 2.3) | New. The previous key, accepted while a key is rotated (decision 11). |
| `RELKIT_DB_CAUSAL_SECRET` | Error code, new with the signed token (task 2.3) | New. A production start with replicas and no key. |
