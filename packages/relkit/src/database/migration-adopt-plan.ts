/**
 * The adoption step of one `relkit db migrate create` (design D15, Labs): which existing tables the
 * imported tables of the diff could take over, and whether the migration renames them
 * (`--adopt-tables`) or creates the imported tables beside them. A candidate must hold every column
 * of the imported table, so an unrelated table that only shares a name ending is never taken. MySQL
 * keeps the names of a table's foreign keys through a rename, which the migration snapshot would no
 * longer match, so `--adopt-tables` is refused there.
 */
import type { MikroORM } from "@mikro-orm/core";
import { adoptionRefused } from "./migration-adopt.js";
import { adoptionCandidates, type TableAdoption } from "./migration-adopt-tables.js";
import type { DatabaseDialect } from "./session.types.js";

/**
 * The tables one migration takes over, and how.
 * @experimental
 */
export interface AdoptionPlan {
  readonly dialect: DatabaseDialect;
  readonly adoptions: readonly TableAdoption[];
  /** Renames the existing tables; otherwise the imported tables are created beside them. */
  readonly rename: boolean;
}

/** The part of MikroORM's migrator the plan reads: the schema the last snapshot records. */
interface SnapshotReader {
  getSchemaFromSnapshot(): Promise<
    { getTables(): { name: string; getColumns(): { name: string }[] }[] } | undefined
  >;
}

/**
 * Plans the adoption of one `create`.
 * @param orm - The open service.
 * @param migrator - Its migrator, which reads the last snapshot.
 * @param request - The dialect, the imported tables with their package tables, and the flag.
 * @returns The plan, or undefined when no imported table has an existing table of its rows.
 * @throws TypeError named `MigrationAdoptionRefused` for `--adopt-tables` on MySQL.
 * @experimental
 */
export async function planAdoption(
  orm: MikroORM,
  migrator: unknown,
  request: {
    readonly dialect: DatabaseDialect;
    readonly imported?: readonly { readonly table: string; readonly source: string }[];
    readonly adoptTables?: boolean;
  },
): Promise<AdoptionPlan | undefined> {
  // An application without imports reads no snapshot here.
  if (request.imported === undefined || request.imported.length === 0) return undefined;
  const snapshot = await (migrator as SnapshotReader).getSchemaFromSnapshot();
  const recorded = new Map(
    (snapshot?.getTables() ?? []).map((table) => [
      table.name,
      table.getColumns().map((column) => column.name),
    ]),
  );
  const columns = columnsOf(orm);
  const candidates = await adoptionCandidates(orm, request.imported, [...recorded.keys()]);
  // A candidate the snapshot does not record, such as the package's own table, is read live.
  const unrecorded = candidates.map(({ from }) => from).filter((from) => !recorded.has(from));
  const held = new Map([...recorded, ...(await databaseColumns(orm, unrecorded))]);
  const adoptions = candidates.filter(({ table, from }) =>
    (columns.get(table) ?? []).every((name) => held.get(from)?.includes(name) === true),
  );
  if (adoptions.length === 0) return undefined;
  const rename = request.adoptTables === true;
  if (rename && request.dialect === "mysql")
    throw adoptionRefused(
      `--adopt-tables cannot run on MySQL: a rename there keeps the table's foreign key names, which the migration snapshot would no longer match. Rename ${adoptions.map(({ from, table }) => `${from} to ${table}`).join(", ")} in a migration of your own, or leave out --adopt-tables to create the imported tables beside them.`,
    );
  return { dialect: request.dialect, adoptions, rename };
}

/** The columns of the given tables as the database holds them. */
async function databaseColumns(
  orm: MikroORM,
  tables: readonly string[],
): Promise<ReadonlyMap<string, readonly string[]>> {
  if (tables.length === 0) return new Map();
  const { DatabaseSchema } = await import("@mikro-orm/sql");
  const schema = await DatabaseSchema.create(
    orm.em.getConnection() as never,
    orm.em.getPlatform() as never,
    orm.config as never,
    undefined,
    undefined,
    [...tables],
  );
  return new Map(
    tables.map((table) => [
      table,
      (schema.getTable(table)?.getColumns() ?? []).map((column) => column.name),
    ]),
  );
}

/** The columns of each table the service's entities declare. */
function columnsOf(orm: MikroORM): ReadonlyMap<string, readonly string[]> {
  const tables = new Map<string, readonly string[]>();
  for (const meta of orm.getMetadata().getAll().values()) {
    if (meta.tableName === undefined || meta.embeddable || meta.virtual) continue;
    const names = Object.values(meta.properties).flatMap((property) => property.fieldNames ?? []);
    tables.set(meta.tableName, names);
  }
  return tables;
}
