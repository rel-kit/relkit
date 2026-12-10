/**
 * Turns the steps of a query builder into MikroORM's SQL query builder and runs it on the
 * session: the invocation's connection and transaction, so a query sees the invocation's writes
 * and rolls back with them. The MikroORM builder is made for each run and never leaves this file.
 */
import { raw } from "@mikro-orm/core";
import type { EntityMetadata, EntityProperty, EntitySchema } from "@mikro-orm/core";
import type { SqlEntityManager } from "@mikro-orm/sql";
import { withCodedFailure } from "./database-failure.js";
import type { EntityRuntime } from "./define-entity.types.js";
import type { Aggregate, QueryState } from "./query-builder.types.js";
import type { SessionPort } from "./session.types.js";

/** What a query builder runs on. */
export interface QueryRun {
  readonly session: SessionPort;
  readonly record: EntityRuntime;
  readonly schema: EntitySchema;
}

type Raw = Record<string, unknown>;
const ROOT = "e";
const aliasOf = (relation: string) => `j_${relation}`;
const COMPARISONS: Readonly<Record<string, string>> = {
  $eq: "=",
  $ne: "<>",
  $gt: ">",
  $gte: ">=",
  $lt: "<",
  $lte: "<=",
};

/** Prefixes the field names of a condition with a join's alias, through `$and`, `$or`, `$not`. */
function qualify(alias: string, where: unknown): unknown {
  if (Array.isArray(where)) return where.map((part) => qualify(alias, part));
  const result: Raw = {};
  for (const [key, value] of Object.entries(where as Raw))
    result[key.startsWith("$") ? key : `${alias}.${key}`] =
      key === "$and" || key === "$or" || key === "$not" ? qualify(alias, value) : value;
  return result;
}

/** The compiled query, with what turns its raw rows into rows. */
interface Compiled {
  readonly qb: ReturnType<SqlEntityManager["createQueryBuilder"]>;
  readonly metaOf: (path: string) => readonly [EntityMetadata, EntityProperty];
}

function compile(em: SqlEntityManager, run: QueryRun, state: QueryState, all: boolean): Compiled {
  const meta = em.getMetadata().get(run.schema as never);
  const platform = em.getPlatform();
  const quote = (id: string) => platform.quoteIdentifier(id);
  const qb = em.createQueryBuilder(run.schema as never, ROOT);
  const metas = new Map<string, EntityMetadata>();
  let many = false;
  for (const join of state.joins) {
    const prop = meta.properties[join.relation as never] as EntityProperty;
    metas.set(join.relation, prop.targetMeta!);
    many ||= prop.kind === "1:m";
    const condition = { $and: qualify(aliasOf(join.relation), join.conditions) };
    const path = `${ROOT}.${join.relation}` as never;
    if (join.left) qb.leftJoin(path, aliasOf(join.relation), condition as never);
    else qb.innerJoin(path, aliasOf(join.relation), condition as never);
  }
  if (state.conditions.length > 0) qb.where({ $and: state.conditions } as never);
  const metaOf = (path: string) => {
    const dot = path.indexOf(".");
    const owner = dot < 0 ? meta : metas.get(path.slice(0, dot))!;
    return [owner, owner.properties[path.slice(dot + 1) as never] as EntityProperty] as const;
  };
  const column = (path: string) => {
    const dot = path.indexOf(".");
    const alias = dot < 0 ? ROOT : aliasOf(path.slice(0, dot));
    return `${quote(alias)}.${quote(metaOf(path)[1].fieldNames[0]!)}`;
  };
  const expression = (item: string | Aggregate) =>
    typeof item === "string"
      ? column(item)
      : `${item.aggregate}(${item.field === undefined ? "*" : column(item.field)})`;
  const selection = state.selection;
  if (selection !== undefined)
    qb.select(
      Object.entries(selection).map(([name, item]) => raw(`${expression(item)} as ${quote(name)}`)),
    );
  else if (many) qb.select(raw(`${quote(ROOT)}.*`)).distinct();
  if (state.groupBy.length > 0) qb.groupBy(state.groupBy.map((path) => raw(column(path))) as never);
  for (const having of state.having)
    for (const [name, condition] of Object.entries(having)) {
      const [text, params] = comparison(expression(selection![name]!), condition);
      qb.andHaving(text, params as unknown[]);
    }
  if (all) {
    const order = state.orderBy.flatMap((entry) =>
      Object.entries(entry).map(([name, direction]) => ({
        [raw(selection?.[name] === undefined ? column(name) : quote(name))]: direction,
      })),
    );
    if (order.length > 0) qb.orderBy(order as never);
    if (state.limit !== undefined) qb.limit(state.limit);
    if (state.offset !== undefined) qb.offset(state.offset);
  }
  return { qb, metaOf };
}

/** One `having` condition as SQL text and its parameters. */
function comparison(expression: string, condition: unknown): readonly [string, unknown[]] {
  if (condition === null) return [`${expression} is null`, []];
  if (typeof condition !== "object" || condition instanceof Date)
    return [`${expression} = ?`, [condition]];
  const parts: string[] = [];
  const params: unknown[] = [];
  for (const [operator, value] of Object.entries(condition)) {
    if (operator === "$in" || operator === "$nin") {
      const list = value as readonly unknown[];
      const not = operator === "$nin" ? "not " : "";
      parts.push(
        list.length === 0
          ? not
            ? "1 = 1"
            : "1 = 0"
          : `${expression} ${not}in (${list.map(() => "?").join(", ")})`,
      );
      params.push(...list);
    } else {
      parts.push(`${expression} ${COMPARISONS[operator]} ?`);
      params.push(value);
    }
  }
  return [parts.join(" and "), params];
}

/** A field value as a row holds it, converted from the column as MikroORM loads it. */
function fieldValue(
  em: SqlEntityManager,
  meta: EntityMetadata,
  prop: EntityProperty,
  value: unknown,
) {
  if (value === null || value === undefined) return null;
  const mapped = em.getComparator().mapResult(meta, { [prop.fieldNames[0]!]: value } as never);
  return (mapped as Raw)[prop.name];
}

/** A selected row: each output name with its converted value. */
function selectedRow(em: SqlEntityManager, compiled: Compiled, state: QueryState, row: Raw): Raw {
  const result: Raw = {};
  for (const [name, item] of Object.entries(state.selection!)) {
    const value = row[name] ?? null;
    if (typeof item === "string") result[name] = fieldValue(em, ...compiled.metaOf(item), value);
    else if (item.aggregate === "count") result[name] = Number(value);
    else if (item.aggregate === "sum" || item.aggregate === "avg")
      result[name] = value === null ? null : Number(value);
    else result[name] = fieldValue(em, ...compiled.metaOf(item.field!), value);
  }
  return result;
}

/** A row of the entity, as a repository returns it: fields, and a `belongsTo` as its key. */
function entityRow(em: SqlEntityManager, run: QueryRun, row: Raw): Raw {
  const meta = em.getMetadata().get(run.schema as never);
  const result: Raw = {};
  for (const prop of meta.props)
    if (prop.kind === "scalar" || prop.kind === "m:1")
      result[prop.name] = fieldValue(em, meta, prop, row[prop.fieldNames[0]!]);
  return result;
}

/**
 * Runs a query and returns its rows.
 * @param run - The entity and its session. @param state - The query's steps.
 * @returns The rows: the selected shape, or the entity's rows without `select`.
 */
export function queryRows(run: QueryRun, state: QueryState): Promise<Raw[]> {
  return withCodedFailure(
    `queryBuilder(${run.record.name})`,
    () =>
      run.session.read(async (em) => {
        const compiled = compile(em, run, state, true);
        const rows = (await compiled.qb.execute("all", false)) as Raw[];
        return rows.map((row) =>
          state.selection === undefined
            ? entityRow(em, run, row)
            : selectedRow(em, compiled, state, row),
        );
      }),
    { entity: run.record.name },
  );
}

/**
 * Counts the rows a query returns without its `limit`, `offset` and `orderBy`.
 * @param run - The entity and its session. @param state - The query's steps.
 * @returns The number of rows, or of groups for a grouped query.
 */
export function queryCount(run: QueryRun, state: QueryState): Promise<number> {
  return withCodedFailure(
    `queryBuilder(${run.record.name}).count`,
    () =>
      run.session.read(async (em) => {
        const { sql, params } = compile(em, run, state, false).qb.toQuery();
        const quote = (id: string) => em.getPlatform().quoteIdentifier(id);
        const rows = (await em.execute(
          `select count(*) as ${quote("count")} from (${sql}) ${quote("relkit_rows")}`,
          [...params],
          "all",
          em.getTransactionContext(),
        )) as Raw[];
        return Number(rows[0]?.["count"] ?? 0);
      }),
    { entity: run.record.name },
  );
}
