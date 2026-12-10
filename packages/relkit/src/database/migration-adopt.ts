/**
 * Adoption of a database whose tables already exist, for `create --initial` when the service's
 * folder already holds its first migration (a repository sample, or a teammate who wrote it): the
 * tables of every entity exist, so that migration is recorded as applied instead of written again,
 * and `up` never runs it on top of the tables. With none of the tables, there is nothing to adopt;
 * with only some, adoption is refused, as MikroORM refuses an initial migration then. A refusal is
 * a `MigrationAdoptionRefused` error whose message names the tables or the applied migrations and
 * holds no value, so `relkit db migrate create --initial` reports it as written.
 */
import type { MikroORM } from "@mikro-orm/core";
import type { Migrator } from "@mikro-orm/migrations";
import type { CreatedMigration } from "./migrations.types.js";

/** The `name` of the error that refuses an adoption; its message is safe to report. */
export const ADOPTION_REFUSED = "MigrationAdoptionRefused";

/**
 * An adoption refusal.
 * @param message - What is wrong and what to do, with table and migration names only.
 * @returns The error, named `MigrationAdoptionRefused`.
 */
export function adoptionRefused(message: string): TypeError {
  return Object.assign(new TypeError(message), { name: ADOPTION_REFUSED });
}

/**
 * Records the folder's first migration as applied when the entities' tables all exist.
 * @param orm - The service's MikroORM instance.
 * @param migrator - Its migrator.
 * @param first - The first pending migration's name.
 * @returns The migration and whether it was recorded.
 * @throws MigrationAdoptionRefused naming the tables when only some of them exist.
 */
export async function adoptExisting(
  orm: MikroORM,
  migrator: Migrator,
  first: string,
): Promise<CreatedMigration> {
  const { tables, present } = await entityTables(orm);
  if (present.length === 0) return { file: first, statements: 0, recorded: false, existing: true };
  if (present.length !== tables.length)
    throw adoptionRefused(
      `Only some tables of the entities exist (${present.join(", ")}): create the missing ones, or remove these, before recording ${first} as applied.`,
    );
  await migrator.getStorage().logMigration({ name: first });
  return { file: first, statements: 0, recorded: true, existing: true };
}

/**
 * The tables of the service's entities, and those of them the database already holds.
 * @param orm - The service's MikroORM instance.
 * @returns Every entity table, and the ones that exist.
 */
export async function entityTables(
  orm: MikroORM,
): Promise<{ readonly tables: readonly string[]; readonly present: readonly string[] }> {
  const connection = orm.em.getConnection() as never;
  const helper = (orm.em.getPlatform() as { getSchemaHelper(): unknown }).getSchemaHelper() as {
    tableExists(connection: never, table: string, schema?: string): Promise<boolean>;
  };
  const tables = [...orm.getMetadata().getAll().values()]
    .filter((meta) => meta.tableName !== undefined && !meta.embeddable && !meta.virtual)
    .map((meta) => meta.tableName);
  const present: string[] = [];
  for (const table of tables) if (await helper.tableExists(connection, table)) present.push(table);
  return { tables, present };
}
