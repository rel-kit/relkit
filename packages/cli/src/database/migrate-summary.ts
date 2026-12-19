/**
 * The sentence `relkit db migrate create | up | down | status` prints on success, built from the
 * result alone: what was written, applied or reverted, or where the migrations stand.
 */
import type { MigrateSuccess } from "./migrate.schemas.js";

/**
 * Pluralizes a migration count.
 * @param count - The count.
 * @returns `1 migration` or `N migrations`.
 */
function migrations(count: number): string {
  return `${count} migration${count === 1 ? "" : "s"}`;
}

/**
 * Describes a successful run.
 * @param result - The worker's result.
 * @returns One sentence for the terminal.
 */
export function migrateSummary(result: MigrateSuccess): string {
  return [mainSummary(result), ...adoptionSummary(result)].join(" ");
}

/**
 * The tables an import took over, or created beside an existing table of their rows (Labs).
 * @param result - The worker's result.
 * @returns Zero or one sentence.
 */
function adoptionSummary(result: MigrateSuccess): readonly string[] {
  const list = (items: readonly { readonly table: string; readonly from: string }[]) =>
    items.map((item) => `${item.from} to ${item.table}`).join(", ");
  if (result.adopted?.length) return [`It renames ${list(result.adopted)}, keeping their rows.`];
  if (result.beside?.length)
    return [
      `It creates ${result.beside.map((item) => item.table).join(", ")} beside ${result.beside.map((item) => item.from).join(", ")}, which keep their rows and are left in place. To rename them instead, delete the migration, restore the .snapshot.json it updated, and run relkit db migrate create --adopt-tables.`,
    ];
  return [];
}

/**
 * Describes what a successful run did.
 * @param result - The worker's result.
 * @returns One sentence.
 */
function mainSummary(result: MigrateSuccess): string {
  const where = `${result.database} (${result.migrationPath})`;
  switch (result.command) {
    case "db migrate create":
      if (result.file === undefined)
        return `No changes: the entities of ${result.database} match the last recorded schema.`;
      if (result.existing === true)
        return result.recorded === true
          ? `Recorded ${result.file} as applied on ${result.database}: its tables already exist.`
          : `${result.file} is already in ${where} and no table exists yet: run relkit db migrate up.`;
      if (result.dialect === "mongo")
        return `Wrote ${result.file} in ${where}. MongoDB has no schema diff: fill it in by hand, then run relkit db migrate up.`;
      return result.recorded === true
        ? `Wrote ${result.file} in ${where} and recorded it as applied: the tables already exist.`
        : `Wrote ${result.file} in ${where}. Review it, then run relkit db migrate up.`;
    case "db migrate up":
      return result.applied?.length
        ? `Applied ${migrations(result.applied.length)} to ${result.database}; it is up to date.`
        : `${result.database} is up to date: no migrations were pending.`;
    case "db migrate down":
      return result.reverted?.length
        ? `Reverted ${result.reverted.join(", ")} on ${result.database}.`
        : `Nothing to revert on ${result.database}.`;
    case "db migrate status":
      return `${result.database}: ${migrations(result.executed?.length ?? 0)} applied, ${result.pending?.length ?? 0} pending${result.unknown?.length ? `, ${result.unknown.length} unknown to this folder (${result.unknown.join(", ")})` : ""}.`;
  }
}
