/** Codes reported by the database module of `relkit/database`: repository keys, filters and commits. */
import type { DiagnosticCodeEntry } from "./codes.types.js";

export const databaseCodes = [
  {
    code: "RELKIT_DB_UPSERT_KEY",
    title: "Upsert needs a unique key",
    happened:
      "An `upsert` named fields in `where` that are not the entity's primary key or one of its unique keys, so the database cannot tell which row to update; on MySQL, its `create` also set a unique column outside that key.",
    fix: "Put the primary key or one complete unique key in `where`, or declare the key in the entity's `uniques`; on MySQL, leave other unique columns out of `create`.",
  },
  {
    code: "RELKIT_DB_VECTOR_VERSION",
    title: "pgvector is too old for a filtered search",
    happened:
      "`findNearest` with `where` needs pgvector 0.8.0 or later for its iterative index scan, and the database has an older version. The message names both versions. Nothing was read.",
    fix: "Upgrade the `vector` extension with `alter extension vector update`, or search without `where`.",
  },
  {
    code: "RELKIT_DB_VECTOR_FIELD",
    title: "findNearest needs a vector field",
    happened:
      "`findNearest` named a field that is not a `t.vector` field with a vector index, a vector of another length, or, on MongoDB, a `where` field the index's `filterBy` does not list; or the entity's database is SQLite or MySQL.",
    fix: "Pass the name of an indexed `t.vector` field and a vector of its dimensions, filter only on `filterBy` fields on MongoDB, and use a `postgres()` or `mongo()` entry.",
  },
  {
    code: "RELKIT_TEST_DATABASE_UNAVAILABLE",
    title: "No test database server",
    happened:
      "A test opened a database service on a `mysql()` entry, and `@relkit/testing` could not create its test database: `MYSQL_URL` is not set, the server cannot be reached, or `@relkit/mysql` is not installed.",
    fix: "Set `MYSQL_URL` to a MySQL server, or start the development one with `relkit docker` and `docker compose up -d --wait`.",
  },
  {
    code: "RELKIT_DB_WRITE_KEY",
    title: "Update and delete need a unique key",
    happened:
      "An `update` or `delete` named fields in `where` that are not one complete primary or unique key, or one of their values was `undefined`, so it could change a row other than the one meant. Nothing was written.",
    fix: "Pass the primary key or one complete unique key with defined values, or use `updateMany` or `deleteMany` to change every row that matches.",
  },
  {
    code: "RELKIT_DB_FILTER_UNDEFINED",
    title: "A bulk write filter holds undefined",
    happened:
      "`updateMany` or `deleteMany` received a `where` with an `undefined` value. Dropping it would widen the write to more rows, so nothing was written.",
    fix: "Pass a defined value, `null` to match a null column, or leave the key out of `where` on purpose.",
  },
  {
    code: "RELKIT_DB_NOT_FOUND",
    title: "No row matched",
    happened: "`findOneOrFail` matched no row.",
    fix: "Use `findOne` when the row may be absent, or check the filter.",
  },
  {
    code: "RELKIT_DB_PAGE",
    title: "Invalid page arguments",
    happened:
      "`findMany` received a `page` that is not a whole number of at least 1, a `perPage` outside 1 to 100, or a `limit` outside 1 to 1000. No statement ran.",
    fix: "Pass a `page` of 1 or more and a `perPage` of at most 100, or a `limit` of at most 1000.",
  },
  {
    code: "RELKIT_DB_FILTER_PARAMS",
    title: "A filter is on without its params",
    happened:
      "A call reached an entity whose filter builds its `where` from params, such as a tenant filter, while the filter was on and no params were given. No statement ran, so no row outside the filter was read or written.",
    fix: "Pass the params with `database.withFilters({ tenant: { organizationId } })` or the call's `filters`, or turn the filter off for that call with `filters: { tenant: false }`.",
  },
  {
    code: "RELKIT_DB_READ_ONLY",
    title: "A read function tried to write",
    happened:
      'A function with `databaseAccess: "read"` called a write method, `transaction` or `database.query`. Its context has no write method in its type, so the call came through a cast or an `extend` method that writes. Nothing was written.',
    fix: 'Move the write to a function without `databaseAccess: "read"`, or remove `databaseAccess: "read"` from this one.',
  },
  {
    code: "RELKIT_DB_CAUSAL_SECRET",
    title: "Read replicas need a causal secret",
    happened:
      "The server runs in production, a `database` entry declares `replicas`, and `RELKIT_CAUSAL_SECRET` is not set. RelKit signs the causal token with that key, and servers that do not share a key drop each other's tokens, so a read after a write could miss it. RelKit refused to open the entry and the application did not become ready. The message names the entry.",
    fix: "Set `RELKIT_CAUSAL_SECRET` to the same random value on every server, such as the output of `openssl rand -base64 32`. To rotate it, move the old value to `RELKIT_CAUSAL_SECRET_PREVIOUS` and set the new one; remove the old value after a day.",
  },
  {
    code: "RELKIT_DB_VIEW_DIALECT",
    title: "The database cannot hold this view",
    happened:
      "A service declares a view its `database` entry cannot hold: any view on a `mongo()` entry, whose database runs no SQL, or a `materialized` view on a `sqlite()` or `mysql()` entry, which have no materialized views. The service did not open, no migration was written, and the application did not become ready. The message names the view and the entry.",
    fix: 'Move the view to a service of a `postgres()` entry, or use `kind: "view"` or `kind: "virtual"` on SQLite and MySQL. On MongoDB, read the entity with the repository methods.',
  },
  {
    code: "RELKIT_DB_AUDIT_NAME",
    title: "An entity takes the audit trail's name",
    happened:
      "A service with an entity that sets `audit: true` also declares an entity named `AuditRecord` or on the table `relkit_audit_records`, which are the audit trail's own. The service did not open, and the application did not become ready. The message names the entity.",
    fix: "Rename the entity, and give it another `table` if it is on `relkit_audit_records`.",
  },
  {
    code: "RELKIT_DB_WHERE_OPERATOR",
    title: "A where uses an operator RelKit does not declare",
    happened:
      "A `where` holds a `$` key outside the declared operators: `$eq`, `$ne`, `$in`, `$nin`, `$gt`, `$gte`, `$lt`, `$lte`, `$like`, `$ilike` and `$exists` on a field, and `$and`, `$or` and `$not` around conditions. It can be a repository read or bulk write, a filter's `where`, a read of a view, the query builder's `where` or a join condition. Nothing was read or written. The message names the entity, the operator and the field.",
    fix: 'Write the condition with the declared operators, such as `{ total: { $gte: 10 } }` or `{ $or: [{ status: "open" }, { status: "paid" }] }`. For anything they cannot say, use the query builder or `database.query` with `sql`.',
  },
  {
    code: "RELKIT_DB_HOOK_FAILED",
    title: "An entity hook failed",
    happened:
      "A `before` or `after` hook of an entity threw during `insert`, `update`, `upsert` or `delete`. The write and its audit record were undone, and the write's span names the entity and the hook.",
    fix: "Read the cause on the error; fix the hook, or the data it rejected.",
  },
  {
    code: "RELKIT_DB_COMMIT_FAILED",
    title: "The invocation's transaction failed to commit",
    happened:
      "The handler returned, but its database transaction failed to commit, so none of its writes were kept and the caller received this error instead of the handler's value.",
    fix: "Read the cause; retry the call when the failure is transient, such as a serialization failure or a lost connection.",
  },
  {
    code: "RELKIT_DB_TRANSACTION_ABORTED",
    title: "A failed write aborted the MongoDB transaction",
    happened:
      "On MongoDB a failed write, such as a duplicate key, aborts the invocation's transaction: MongoDB has no savepoints. The invocation failed with this code even if the handler caught the error, and none of its writes were kept. A nested call joins its caller's transaction, so its failed write fails the caller too.",
    fix: 'Check before writing, such as reading the unique key first, or set `transaction: "per-call"` on a function that must go on after a failed write.',
  },
  {
    code: "RELKIT_DB_TRANSACTIONS_REQUIRED",
    title: "MongoDB needs a replica set",
    happened:
      "A `mongo()` entry points at a standalone MongoDB server, which cannot run transactions, so RelKit refused to open it and the application did not become ready. The message names the entry.",
    fix: "Run MongoDB as a replica set; a single node is enough. The `compose.yaml` service that `relkit docker` writes is one, and so is every MongoDB Atlas cluster.",
  },
  {
    code: "RELKIT_DB_QUERY_DIALECT",
    title: "database.query and queryBuilder run SQL",
    happened:
      "`database.query` or `queryBuilder` was called on a service of a `mongo()` entry. Each runs a SQL statement, which MongoDB has none of. Nothing ran.",
    fix: "Use the repository methods.",
  },
  {
    code: "RELKIT_DB_LONG_TRANSACTION",
    title: "A transaction stayed open too long",
    happened:
      "An invocation held its database transaction past `telemetry.database.longTransactionMs` (5000 ms by default), which keeps row locks on Postgres and MySQL and the only write lock on SQLite. The transaction was not cut.",
    fix: 'Set `transaction: "per-call"` on a function that waits on a model, an HTTP call or a stream, so each write commits on its own.',
  },
  {
    code: "RELKIT_DB_MIGRATION_LOCKED",
    title: "Another migration run holds the lock",
    happened:
      "A MongoDB migration run found the lock of another run, and waits until that run ends or its lock expires, ten minutes after it was taken.",
    fix: "Wait for the other run. If it crashed, wait until its lock expires; the message goes away on its own.",
  },
  {
    code: "RELKIT_DB_MIGRATION_PENDING",
    title: "A migration is pending",
    happened:
      "The database has not applied a migration that the build lists, or `relkit db migrate status --check` found one. A server stays not ready until it is applied, and applies nothing itself. `relkit check` also reports it when an imported service needs a table or column that no migration creates yet; that message names the import and the package's installed version.",
    fix: "For an imported service, run `relkit db migrate create` and review the migration first. Then run `relkit db migrate up`, or `node server/migrate.js` from the image before the new server takes traffic, then start or check again.",
  },
  {
    code: "RELKIT_DB_MIGRATION_UNKNOWN",
    title: "The database has a migration this build does not know",
    happened:
      "The database has applied a migration that this build does not list, usually after a deploy was rolled back. The server is ready; RelKit never runs `down` on its own.",
    fix: "Deploy the build that has the migration again, or roll the schema back yourself with `relkit db migrate down` from that build.",
  },
  {
    code: "RELKIT_DB_SCHEMA_DRIFT",
    title: "The entities differ from the recorded schema",
    happened:
      "`relkit db migrate status --check` found entity changes that no migration records yet.",
    fix: "Run `relkit db migrate create` to write the migration, review it, and commit it with the entity change.",
  },
  {
    code: "RELKIT_DB_SLOW_QUERY",
    title: "A statement was slow",
    happened:
      "A SQL statement took at least `telemetry.database.slowQueryMs` (200 ms by default). The warning carries the statement text, never its parameters, and links to the trace that ran it.",
    fix: "Open the trace to see which call ran it, then add an index for its `where` and `orderBy`, read fewer rows, or raise `slowQueryMs` if the time is expected.",
  },
  {
    code: "RELKIT_DB_REPEATED_STATEMENT",
    title: "One invocation repeated a statement",
    happened:
      "One invocation ran the same statement shape more than 10 times, as a loop that reads one row per item does (an N+1 query).",
    fix: "Load the rows in one query: `findMany` with `where: { id: { $in: ids } }`, or `populate` the relation on the read that lists the items.",
  },
  {
    code: "RELKIT_DB_HELD_SEND_FAILED",
    title: "A publish or trigger failed after the commit",
    happened:
      "A publish or job trigger made in a handler was held until the handler's writes committed, and sending it then failed. Held sends are at most once: it was not retried, and the writes stay.",
    fix: "Look up the event or run by the id in the message; publish or trigger it again if it is safe, or keep events and runs on the invocation's Postgres entry so they commit with the writes.",
  },
  {
    code: "RELKIT_DB_CROSS_DATABASE",
    title: "One invocation wrote to two databases",
    happened:
      "A handler wrote to two database services. Each commits on its own, so if the second commit fails the first database keeps its writes.",
    fix: "Write to one database per invocation, or make the second write safe to repeat and retry it, such as through a job.",
  },
  {
    code: "RELKIT_DB_UNIQUE_VIOLATION",
    title: "A write breaks a unique key",
    happened:
      "An insert, update or upsert, or a statement of `database.query`, would give two rows the same value in a unique key, and the database refused it. The message names the entity and the method, and `cause` holds the driver's message. The write was not kept.",
    fix: "Catch the error by its code where a duplicate is expected, such as an email that is already registered, or use `upsert` with the unique key in `where`.",
  },
  {
    code: "RELKIT_DB_FOREIGN_KEY_VIOLATION",
    title: "A write breaks a foreign key",
    happened:
      "A write refers to a row that does not exist, or deletes a row that another row still refers to, and the database refused it. The message names the entity and the method. The write was not kept.",
    fix: "Insert the row it refers to first, or delete or update the rows that refer to it; set `onDelete` on the relation to let the database do so.",
  },
  {
    code: "RELKIT_DB_NOT_NULL_VIOLATION",
    title: "A required column has no value",
    happened:
      "A write left a column without a value that the table requires, and the database refused it. The entity's types catch this at compile time, so the table and the entity likely differ, or the statement came from `database.query`.",
    fix: "Pass the value, or run `relkit db migrate status --check` and apply the pending migrations so the table matches the entity.",
  },
  {
    code: "RELKIT_DB_CHECK_VIOLATION",
    title: "A write breaks a check constraint",
    happened:
      "A write holds a value the table's check constraint refuses, such as a text outside the values of a `t.enum` field. The write was not kept.",
    fix: "Pass a value the field allows, or apply the pending migrations when the entity's values changed.",
  },
  {
    code: "RELKIT_DB_LOCK_CONFLICT",
    title: "A deadlock or a lock wait timeout",
    happened:
      "The database ended the statement because two transactions waited for each other, or because it waited too long for a lock another transaction holds. The invocation's transaction was rolled back.",
    fix: "Run the function again: the conflict is usually gone. If it repeats, write the rows in the same order in every function, and keep transactions short.",
  },
  {
    code: "RELKIT_DB_CONNECTION_FAILED",
    title: "The database could not be reached",
    happened:
      "A database call failed because the connection could not be opened or was lost: the server is down, the URL or the credentials are wrong, or the pool has no free connection in time. `cause` holds the driver's message.",
    fix: "Check that the database runs and that the entry's URL is right, then run the call again.",
  },
  {
    code: "RELKIT_DB_STATEMENT_FAILED",
    title: "The database refused a statement",
    happened:
      "A database call failed for a reason with no code of its own, such as a table that does not exist yet, a syntax error in a `database.query` statement, or a value the column cannot hold. The message names what ran, and `cause` holds the driver's message.",
    fix: "Read `cause.message`. For a missing table or column, apply the pending migrations; for a `database.query` statement, correct its SQL.",
  },
] as const satisfies readonly DiagnosticCodeEntry[];
