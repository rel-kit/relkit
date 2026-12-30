/** Tells the caller of a run which migration starts and which one finished. `@relkit/mongodb` has the same file. */
import type { MigrationRunOptions } from "./migrations.types.js";

/** The events of MikroORM's migrator, for SQL databases and MongoDB alike. */
interface MigratorEvents {
  readonly on: (event: MigratorEvent, listener: MigratorListener) => unknown;
  readonly off: (event: MigratorEvent, listener: MigratorListener) => unknown;
}

type MigratorEvent = "migrating" | "migrated" | "reverting" | "reverted";
type MigratorListener = (migration: { readonly name: string }) => Promise<void>;

/**
 * Runs migrations and tells the caller about each one.
 * @typeParam Value - The result of the run.
 * @param migrator - The migrator that runs them.
 * @param options - The options of the run, with the listener when there is one.
 * @param run - The run.
 * @returns Its result, after the listener was removed.
 */
export async function withMigrationProgress<Value>(
  migrator: MigratorEvents,
  { onMigration }: MigrationRunOptions,
  run: () => Promise<Value>,
): Promise<Value> {
  if (onMigration === undefined) {
    return run();
  }

  const telling = (stage: "started" | "finished") => async (migration: { readonly name: string }) =>
    onMigration(migration.name.replace(/\.[jt]s$/u, ""), stage);
  const started = telling("started");
  const finished = telling("finished");
  const listeners = [
    ["migrating", started],
    ["reverting", started],
    ["migrated", finished],
    ["reverted", finished],
  ] as const;
  listeners.forEach(([event, listener]) => migrator.on(event, listener));
  try {
    return await run();
  } finally {
    listeners.forEach(([event, listener]) => migrator.off(event, listener));
  }
}
