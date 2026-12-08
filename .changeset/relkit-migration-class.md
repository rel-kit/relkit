---
"relkit": minor
---

Breaking: `Migration` of `relkit/database/migrations` is a class RelKit declares, in place of a re-export of MikroORM's. Migration files that `relkit db migrate create` wrote run unchanged: the class has `name`, `up`, `down`, `isTransactional`, `addSql` and `execute`, and `addSql` and `execute` also take a statement built with `sql`. These members of MikroORM's class are no longer there: `getEntityManager`, `getQueries`, `reset`, `setTransactionContext`, the protected `driver`, `config` and `ctx`, and a query builder or a MikroORM `raw()` fragment as the argument of `addSql` and `execute`. Before: `await this.getEntityManager().execute("update orders set status = ?", ["open"])` After: `await this.execute("update orders set status = ?", ["open"])`

Breaking: `openMigrations` and the types `Migrations`, `MigrationsOptions`, `MigrationStatus`, `CreatedMigration` and `ListedMigration` moved to `relkit/database/server`, which RelKit's own packages import. `relkit/database/migrations` now exports only what a migration file imports. Before: `import { openMigrations } from "relkit/database/migrations"` After: `import { openMigrations } from "relkit/database/server"`
