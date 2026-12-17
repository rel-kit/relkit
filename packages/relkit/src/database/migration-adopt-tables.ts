/**
 * Adopting the tables of an import (design D15, Labs). An imported entity's table carries the
 * import's prefix; the rows it should hold may already be in a table of the same entity without it,
 * from before the application imported the package, or under another prefix, after the import's
 * folder was renamed. `relkit db migrate create --adopt-tables` finds that table and writes a rename
 * where the diff creates the new one, keeping its rows: the new table's indexes and constraints are
 * renamed on Postgres and MySQL, and rebuilt under their new names on SQLite. Without the flag the
 * new table is created beside the old one, which the result names, and the old one is not dropped. The old table is expected to
 * have the package's columns: a column change goes in a migration of its own.
 */
import type { MikroORM } from "@mikro-orm/core";
import type { DatabaseDialect } from "./session.types.js";

/**
 * An imported table and the table of its rows.
 * @experimental
 */
export interface TableAdoption {
  /** The imported table, with the import's prefix. */
  readonly table: string;
  /** The existing table it takes over. */
  readonly from: string;
}

/**
 * The existing tables the imported tables of a diff could take over: the package's own table, or
 * the same table under another prefix that no entity declares any more.
 * @param orm - The open service.
 * @param imported - Each imported table with the package's table name.
 * @param recorded - The tables the last migration snapshot records.
 * @returns One adoption per imported table that does not exist yet and has such a table.
 * @experimental
 */
export async function adoptionCandidates(
  orm: MikroORM,
  imported: readonly { readonly table: string; readonly source: string }[],
  recorded: readonly string[],
): Promise<readonly TableAdoption[]> {
  const connection = orm.em.getConnection() as never;
  const helper = (orm.em.getPlatform() as { getSchemaHelper(): unknown }).getSchemaHelper() as {
    tableExists(connection: never, table: string): Promise<boolean>;
  };
  const declared = new Set(
    [...orm.getMetadata().getAll().values()].map((meta) => meta.tableName as string),
  );
  const found: TableAdoption[] = [];
  for (const { table, source } of imported) {
    if (await helper.tableExists(connection, table)) continue;
    const others = recorded.filter(
      (name) => name !== table && name.endsWith(`_${source}`) && !declared.has(name),
    );
    for (const from of [source, ...others])
      if (!declared.has(from) && (await helper.tableExists(connection, from))) {
        found.push({ table, from });
        break;
      }
  }
  return found;
}

/**
 * Rewrites a diff so each adopted table is renamed instead of created, and renamed back on `down`.
 * @param dialect - The service's dialect.
 * @param adoptions - The tables to adopt.
 * @param diff - The `up` and `down` statements MikroORM wrote.
 * @returns The rewritten statements.
 * @experimental
 */
export function adoptTables(
  dialect: DatabaseDialect,
  adoptions: readonly TableAdoption[],
  diff: { readonly up: readonly string[]; readonly down: readonly string[] },
): { up: string[]; down: string[] } {
  const q = (name: string) => (dialect === "postgres" ? `"${name}"` : `\`${name}\``);
  const names = new Set(adoptions.flatMap(({ table, from }) => [table, from]));
  // A statement about an adopted table, or the old one: create, drop, its indexes and constraints.
  const touches = (statement: string) =>
    [...names].some((name) =>
      new RegExp(`(?:table(?: if exists)?|on) ${escape(q(name))}`, "u").test(statement),
    );
  const moves = adoptions.map(({ table, from }) => ({
    table,
    from,
    objects: diff.up.flatMap((statement) => objectOf(statement, { quoted: q(table), table, from })),
  }));
  const up = moves.flatMap(({ table, from, objects }) => [
    renameTable(dialect, q, { from, to: table }),
    ...objects.flatMap((object) =>
      renameObject(object, { dialect, q, table, from: object.old, to: object.name }),
    ),
  ]);
  const down = moves.flatMap(({ table, from, objects }) => [
    ...objects.flatMap((object) =>
      renameObject(
        { ...object, statement: object.statement.replaceAll(q(object.name), q(object.old)) },
        { dialect, q, table, from: object.name, to: object.old },
      ),
    ),
    renameTable(dialect, q, { from: table, to: from }),
  ]);
  // Bun's SQLite runs with legacy_alter_table on, under which a rename leaves the references of
  // other tables on the old name: the foreign keys of an adopted table would then point nowhere.
  const modern = dialect === "sqlite" ? ["pragma legacy_alter_table = off;"] : [];
  return {
    // The renames come first: a kept statement, such as a new table's foreign key, may name an
    // adopted table under its new name.
    up: [...modern, ...up, ...diff.up.filter((statement) => !touches(statement))],
    down: [...diff.down.filter((statement) => !touches(statement)), ...modern, ...down],
  };
}

/**
 * Rewrites a diff so the existing tables of adoptable rows stay in place beside the new ones: their
 * drop leaves `up`, and their re-creation leaves `down`.
 * @param dialect - The service's dialect.
 * @param adoptions - The tables that could have been adopted.
 * @param diff - The `up` and `down` statements MikroORM wrote.
 * @returns The rewritten statements.
 * @experimental
 */
export function keepTables(
  dialect: DatabaseDialect,
  adoptions: readonly TableAdoption[],
  diff: { readonly up: readonly string[]; readonly down: readonly string[] },
): { up: string[]; down: string[] } {
  const q = (name: string) => (dialect === "postgres" ? `"${name}"` : `\`${name}\``);
  const touches = (statement: string) =>
    adoptions.some(({ from }) =>
      new RegExp(`(?:table(?: if exists)?|on) ${escape(q(from))}`, "u").test(statement),
    );
  return {
    up: diff.up.filter((statement) => !touches(statement)),
    down: diff.down.filter((statement) => !touches(statement)),
  };
}

/** An index or constraint the diff makes on the new table, with the name it had on the old one. */
interface TableObject {
  readonly kind: "index" | "constraint" | "pkey";
  readonly name: string;
  readonly old: string;
  readonly statement: string;
}

/**
 * The index or constraint a statement makes on the new table, if any.
 * @param statement - One statement of the diff's `up`.
 * @param where - The new table, quoted and plain, and the table it takes over.
 * @returns Zero or one object.
 */
function objectOf(
  statement: string,
  where: { readonly quoted: string; readonly table: string; readonly from: string },
): readonly TableObject[] {
  const { quoted, table, from } = where;
  if (statement.startsWith(`create table ${quoted}`)) {
    return [{ kind: "pkey", name: `${table}_pkey`, old: `${from}_pkey`, statement }];
  }
  const index = new RegExp(
    `^create (?:unique )?index [\`"]([^\`"]+)[\`"] on ${escape(quoted)}`,
    "u",
  ).exec(statement)?.[1];
  const constraint = new RegExp(
    `^alter table ${escape(quoted)} add constraint [\`"]([^\`"]+)[\`"]`,
    "u",
  ).exec(statement)?.[1];
  const name = index ?? constraint;
  if (name === undefined || !name.startsWith(table)) return [];
  return [
    {
      kind: index === undefined ? "constraint" : "index",
      name,
      old: `${from}${name.slice(table.length)}`,
      statement,
    },
  ];
}

/** A rename of a table, or of an index or constraint of `table`. */
interface Rename {
  readonly from: string;
  readonly to: string;
}

/**
 * Renames a table.
 * @param dialect - The service's dialect.
 * @param q - Quotes a name for the dialect.
 * @param rename - The old and new names.
 * @returns The statement.
 */
function renameTable(
  dialect: DatabaseDialect,
  q: (name: string) => string,
  { from, to }: Rename,
): string {
  if (dialect === "mysql") return `rename table ${q(from)} to ${q(to)};`;
  return `alter table ${q(from)} rename to ${q(to)};`;
}

/**
 * Renames an index or constraint of a table, after the table itself was renamed.
 * @param object - The index or constraint, with the statement that builds it under its new name.
 * @param rename - The dialect, the quoting, the renamed table and the object's old and new names.
 * @returns The statements: none where the dialect keeps the name in the table's definition.
 */
function renameObject(
  object: TableObject,
  rename: Rename & {
    readonly dialect: DatabaseDialect;
    readonly q: (name: string) => string;
    readonly table: string;
  },
): readonly string[] {
  const { dialect, q, table, from, to } = rename;
  if (object.kind !== "index") {
    // Only Postgres names primary and foreign keys apart from the table: MySQL names no primary
    // key and keeps its foreign key names, and SQLite keeps both in the table's definition.
    if (dialect !== "postgres") return [];
    return [`alter table ${q(table)} rename constraint ${q(from)} to ${q(to)};`];
  }
  if (dialect === "postgres") return [`alter index ${q(from)} rename to ${q(to)};`];
  if (dialect === "mysql") return [`alter table ${q(table)} rename index ${q(from)} to ${q(to)};`];
  // SQLite renames no index: the old one is dropped and the new one built.
  return [`drop index if exists ${q(from)};`, object.statement];
}

/** A string as a literal in a regular expression. */
function escape(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&");
}
