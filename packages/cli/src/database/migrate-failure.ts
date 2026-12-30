/**
 * Says what a failed `relkit db migrate` left behind. The database is asked again after a failure,
 * because each dialect undoes a different part of a run that stopped.
 */
import type { CliFailureError } from "../cli-errors.js";
import { failWith, recordOf } from "../cli-failure.js";
import type { MigrateAction } from "./migrate.schemas.js";

const FAILED = "RELKIT_DB_MIGRATE_FAILED";

/** What did not happen when a run stopped before its first migration. */
const NOTHING_DONE: Readonly<Record<MigrateAction, string>> = {
  create: "No migration was created.",
  up: "No migration was applied.",
  down: "No migration was reverted.",
  status: "The state of the migrations could not be read.",
};

/** What stays of the migration that failed, on the databases that do not undo it. */
const HALF_APPLIED: Readonly<Partial<Record<string, string>>> = {
  mysql:
    "MySQL commits each schema statement at once, so statements of the failed migration may stay applied.",
  mongo: "MongoDB does not undo a failed migration, so a part of it may stay applied.",
};

/** The open migrations, as far as a failure reads them. */
export interface MigrationState {
  readonly status: () => Promise<{ readonly executed: readonly string[] }>;
}

/** A run that failed after the database was opened. */
export interface StoppedRun {
  readonly action: MigrateAction;
  readonly dialect: string;
  /** The migrations the run finished before it stopped. The failure may have undone them. */
  readonly finished: readonly string[];
  readonly migrations: MigrationState;
  /** Whether the migration that failed asked for no transaction. */
  readonly outsideTransaction: boolean;
  /** The migration files the run wrote. */
  readonly written: () => Promise<readonly string[]>;
}

/**
 * Builds the failure of a run that stopped before it changed anything.
 * @typeParam Thrown - The caught value, narrowed when its record is read.
 * @param action - The subcommand.
 * @param thrown - Why it stopped.
 * @returns The failure, with the error as its cause.
 */
export function notStarted<Thrown>(action: MigrateAction, thrown: Thrown): CliFailureError {
  return failWith({
    code: FAILED,
    message: NOTHING_DONE[action],
    causes: [recordOf(thrown, FAILED)],
  });
}

/**
 * Builds the failure of a run that stopped at a migration.
 * @typeParam Thrown - The caught value, narrowed when its record is read.
 * @param run - The run, and the migrations it finished.
 * @param thrown - Why it stopped.
 * @returns The failure, which says what the database records as done.
 */
export async function stoppedRun<Thrown>(
  run: StoppedRun,
  thrown: Thrown,
): Promise<CliFailureError> {
  const changes = run.action === "up" || run.action === "down";
  const sentences = changes ? [await recordedChange(run), halfApplied(run)] : [await wrote(run)];

  return failWith({
    code: FAILED,
    message: sentences.filter((sentence) => sentence !== undefined).join(" "),
    causes: [recordOf(thrown, FAILED)],
  });
}

function halfApplied({ dialect, outsideTransaction }: StoppedRun): string | undefined {
  const always = HALF_APPLIED[dialect];

  return always === undefined && outsideTransaction
    ? "A migration that runs outside a transaction is not undone, so a part of it may stay applied."
    : always;
}

async function wrote({ action, written }: StoppedRun): Promise<string> {
  const files = action === "create" ? await written() : [];

  return files.length === 0
    ? NOTHING_DONE[action]
    : `The command failed after it wrote the migration ${files.join(", ")}.`;
}

/** Keeps the finished migrations the database still records. */
async function recordedChange({ action, finished, migrations }: StoppedRun): Promise<string> {
  // The database that failed may not answer; the failure is reported without its state then.
  const after = await migrations.status().then(
    ({ executed }) => executed,
    () => undefined,
  );
  if (after === undefined) {
    return "The migration failed, and the database did not say what was applied. Run `relkit db migrate status` to see it.";
  }

  const reverts = action === "down";
  const changed = finished.filter((name) => after.includes(name) !== reverts);

  return changed.length === 0
    ? NOTHING_DONE[action]
    : `The run failed after these migrations were ${reverts ? "reverted" : "applied"}: ${changed.join(", ")}.`;
}
