/**
 * The base class of a migration file. RelKit declares it, so a migration file an application
 * commits compiles against RelKit alone and keeps working when the ORM beneath changes. The class
 * holds the ORM's own migration in a private field and forwards to it; the members the ORM's runner
 * calls are attached to the instance by `bindMigrationRunner`, outside the declared class.
 */
import { bindMigrationRunner, type MigrationRunnerPort } from "./migration-runner-port.js";
import type { SqlParameter, SqlStatement } from "./sql.types.js";

/**
 * A migration of a database service on SQLite, Postgres or MySQL. `relkit db migrate create` writes
 * one from the entity diff; a migration written by hand has the same shape.
 * @example
 * ```ts
 * import { Migration } from "relkit/database/migrations";
 *
 * export class Migration20261208000000_notes extends Migration {
 *   override name = "Migration20261208000000_notes";
 *
 *   override up(): void {
 *     this.addSql("create table notes (id integer primary key, body text not null)");
 *   }
 *
 *   override down(): void {
 *     this.addSql("drop table notes");
 *   }
 * }
 * ```
 * @category Database
 * @since 0.13.0
 */
export abstract class Migration {
  /** The name the migration log records; the generator sets it to the file name. */
  name?: string;
  readonly #port: MigrationRunnerPort;

  /**
   * RelKit constructs a migration when it runs it; a migration file declares no constructor.
   * @param runtime - What RelKit passes to the migration it runs.
   */
  constructor(...runtime: readonly unknown[]) {
    this.#port = bindMigrationRunner(this, runtime);
  }

  /** Applies the migration: queue statements with `addSql`, or run them with `execute`. */
  abstract up(): Promise<void> | void;

  /**
   * Reverts the migration. Without an override, the migration cannot be reverted.
   * @throws Error when the migration has no `down`.
   */
  down(): Promise<void> | void {
    throw new Error("This migration cannot be reverted");
  }

  /**
   * Whether the migration runs in a transaction. Override it to return `false` for a statement the
   * database refuses inside one, such as `create index concurrently` on Postgres.
   * @returns `true` unless overridden.
   */
  isTransactional(): boolean {
    return true;
  }

  /**
   * Queues a statement; the queued statements run in order after `up` or `down` returns.
   * @param statement - SQL text, or a statement built with `sql`.
   */
  addSql(statement: string | SqlStatement): void {
    this.#port.add(statement);
  }

  /**
   * Runs a statement now, in the migration's transaction, and returns its rows.
   * @param statement - SQL text with `?` placeholders, or a statement built with `sql`.
   * @param parameters - The bound parameters of SQL text.
   * @returns The rows the statement returns.
   */
  execute<Row = Record<string, SqlParameter>>(
    statement: string | SqlStatement<Row>,
    parameters: readonly SqlParameter[] = [],
  ): Promise<readonly Row[]> {
    return typeof statement === "string"
      ? this.#port.execute<Row>(statement, parameters)
      : this.#port.execute<Row>(statement.text, statement.parameters);
  }
}
