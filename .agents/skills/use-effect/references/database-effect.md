# relkit/database + Effect

Load only when the requested scope or its owning service uses the `relkit/database` module
(`defineEntity`, `defineDatabase`, `context.database`).

## Official reference and version check

Read the database guide of the RelKit docs (`apps/docs/content/docs/modules/database`) and the
module's source in `packages/relkit/src/database` for the operation. MikroORM is internal: never
import `@mikro-orm/*` in application code. For joins, grouping and aggregates use `queryBuilder`
of `relkit/database`; for anything else, `database.query` with `sql`. Check the installed `relkit` version before using an API.

## Apply at the database boundary

- Entities are declared once with `defineEntity`; payload contracts come from
  `Entity.schema.row`, `insert`, `update` and `id` (Standard Schema values with `pick`, `omit`,
  `partial` and `extend`), and `Entity.schema.page(row)` for a paginated read. Use the
  appropriate contract, preserving defaults, generated keys, nullable fields and partial
  updates. Decode unknown inputs with `Schema.decodeUnknownEffect` or the Standard Schema's
  `validate` inside Effect workflows.
- Repository methods (`findOne`, `findMany`, `insert`, `update`, `upsert`, `delete`, the bulk
  methods) and ``database.query(sql`…`)`` return Promises. Bridge them with
  `Effect.tryPromise` and typed tagged failures, mapping `DatabaseError` by its
  `RELKIT_DB_*` code; never classify a failure by its rendered message. Add query methods with
  the single `extend` of the entity or of `defineDatabase`, not with a second repository.
- Keep entity declarations distinct from query execution. Group persistence operations in a
  domain Service with live/test Layers when the scope already does so. Keep persistence schemas
  in `.schemas.ts` companions and derive `.types.ts` contracts; preserve differences between
  stored rows and public domain models. Apply the main skill's documentation and observability
  rules: database spans and statements are recorded by RelKit, so do not add a second span per
  call.

Verify Effect Schema behavior against `<project-root>/repos/effect`, using the Schema/parser
source and tests indexed in `api-selection.md`. Verify `relkit/database` behavior against its
source and tests (`packages/relkit/tests/database`).

Under the owner's root `tests/`, use Vitest with `@effect/vitest` for changed decode/write
behavior, defaults/nullability, and repository failure/cleanup, on a database from
`createTestDatabase` of `@relkit/testing` (in-memory SQLite, or the embedded Postgres with
`{ kind: "postgres" }`).

## Transaction and adapter guarantees

For changes involving concurrent writes, persisted workflows, or custom schema
factories, apply the relevant [behavioral contracts](contracts-and-testing.md):

- Identify which reads/writes and ledger/outbox changes must commit together. A function's
  writes share one transaction per invocation, each write in its own savepoint, unless the
  function sets `transaction: "per-call"`; publishes and triggers leave after the commit, at most
  once; a nested call joins in a savepoint. Keep a `transaction` handle within its callback.
  Local interruption masking does not provide database atomicity or rollback.
- Verify the actual conflict/ownership protocol: missing-row locking, unique
  constraints, compare-and-set predicates, and lock order differ from ordinary
  reads. Guard settlement against stale ownership when the contract requires it.
- Retry only structurally recognized, replay-safe failures with bounded policy.
  Inspect the installed driver's wrapped error/Cause shape; do not classify
  deadlocks or transaction safety through arbitrary rendered-message matches.
  Preserve unrelated failures, defects, and interruption.
- Keep durable mutations authoritative and coordinate notifications with commit.
  A best-effort wake may use recovery polling; a failed write must remain visible.
  Test competing writes and the changed commit/notification crash window.
- Preserve the application's migration owner, `relkit db migrate`. When code derives or
  customizes schema/DDL, verify changed columns/defaults/nullability and indexes
  against actual migrated tables, including batch and alternate insert paths.
- If application time governs persisted eligibility, bind injected Clock time
  for deterministic tests against real storage. Preserve an existing requirement
  for database-authoritative time; use live coverage for driver/network behavior.

Do not add lock protocols, outbox tables, migrations, or a second migration system
to an unrelated schema/service refactor. Exercise guarantees the scoped change
actually owns and use the project's pinned RelKit and Effect APIs.
