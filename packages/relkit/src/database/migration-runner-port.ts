/**
 * Where RelKit's `Migration` meets MikroORM's migration runner. The runner constructs a migration
 * with its driver and configuration and calls `reset`, `setTransactionContext` and `getQueries` on
 * it. RelKit's class declares none of those: this module wraps MikroORM's own `Migration` and
 * attaches the three to the instance, so a change of the runner's protocol is absorbed here and a
 * migration file never sees it.
 */
import { raw } from "@mikro-orm/core";
import { Migration as OrmMigration } from "@mikro-orm/migrations";
import { isStatement } from "./sql.js";
import type { SqlParameter, SqlStatement } from "./sql.types.js";

/** What RelKit's `Migration` asks of the wrapped migration. */
export interface MigrationRunnerPort {
  /** Queues a statement for the runner. */
  readonly add: (statement: string | SqlStatement) => void;
  /** Runs a statement in the runner's transaction. */
  readonly execute: <Row>(text: string, parameters: readonly SqlParameter[]) => Promise<Row[]>;
}

/** MikroORM's migration, with the `up` it requires; RelKit's migration holds the real one. */
class WrappedMigration extends OrmMigration {
  override up(): void {}
}

/**
 * Wraps MikroORM's migration for one RelKit migration and gives the instance the runner's members.
 * @param migration - The RelKit migration being constructed.
 * @param runtime - The driver and configuration the runner passed to its constructor.
 * @returns The port the migration forwards to.
 */
export function bindMigrationRunner(
  migration: object,
  runtime: readonly unknown[],
): MigrationRunnerPort {
  const wrapped = new WrappedMigration(runtime[0] as never, runtime[1] as never);
  const hidden = { enumerable: false, configurable: true, writable: true };
  Object.defineProperties(migration, {
    reset: { ...hidden, value: () => wrapped.reset() },
    setTransactionContext: {
      ...hidden,
      value: (context: never) => wrapped.setTransactionContext(context),
    },
    getQueries: { ...hidden, value: () => wrapped.getQueries() },
  });
  return {
    add: (statement) =>
      wrapped.addSql(
        isStatement(statement)
          ? raw(statement.text, [...statement.parameters])
          : (statement as string),
      ),
    execute: async <Row>(text: string, parameters: readonly SqlParameter[]) =>
      (await wrapped.execute(text, [...parameters])) as Row[],
  };
}
