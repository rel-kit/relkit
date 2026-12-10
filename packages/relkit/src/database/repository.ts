/**
 * The built-in repository of one entity, bound to a session. Reads go straight to MikroORM with
 * RelKit's `undefined` rule applied and return plain rows; writes live in `repository-writes.ts`.
 * `bindRepository` adds the entity's `extend` methods on top: a built-in name replaces the method,
 * and the callback always receives the built-in repository, so a replacement cannot call itself.
 */
import { wrap } from "@mikro-orm/core";
import type { FindOptions } from "@mikro-orm/core";
import { databaseError } from "./database-errors.js";
import { withCodedFailure } from "./database-failure.js";
import { readFilter, type FilterRecord } from "./repository-keys.js";
import { filterOption, withActiveFilters } from "./entity-filters.js";
import type { FilterSettings } from "./entity-filters.types.js";
import { writeMethods } from "./repository-writes.js";
import { lifecycleWrites } from "./entity-lifecycle.js";
import { findPage } from "./repository-page.js";
import type { RepositoryBinding } from "./session.types.js";
import type { DatabaseTelemetry } from "./database-telemetry.types.js";
import { observedRepository } from "./repository-telemetry.js";
import type { NearestArgs } from "./vector.js";

/** A plain row as the run time returns it. */
export type PlainRow = Record<string, unknown>;

/** The run-time shape of a repository. */
export type RuntimeRepository = Record<string, (...args: any[]) => Promise<unknown>>;

/** The read arguments as the run time sees them. */
export interface ReadArgs {
  readonly where?: FilterRecord;
  readonly orderBy?: object;
  readonly populate?: readonly string[];
  readonly limit?: number;
  readonly offset?: number;
  readonly page?: number;
  readonly perPage?: number;
  /** Filters this call turns on, off or gives params. */
  readonly filters?: FilterSettings;
}

/**
 * Turns a loaded entity into a plain row: relations become keys unless populated.
 * @param entity - A MikroORM entity or null.
 * @returns The plain row, or null.
 */
export function toRow(entity: object | null): PlainRow | null {
  return entity === null ? null : (hexIds(wrap(entity).toObject()) as PlainRow);
}

/**
 * Turns MongoDB ObjectIds in a row, and in its populated relations, into their hex strings. MikroORM
 * serializes the key itself, but a server build that bundles a second copy of its core does not
 * recognize the driver's ObjectId, so RelKit converts what is left.
 * @param value - A plain row, a list of rows or a value.
 * @returns The value with every ObjectId as a string.
 */
function hexIds(value: unknown): unknown {
  if (value === null || typeof value !== "object" || value instanceof Date) return value;
  const id = value as { _bsontype?: unknown; toHexString?: () => string };
  if (id._bsontype === "ObjectId" && typeof id.toHexString === "function") return id.toHexString();
  if (Array.isArray(value)) return value.map(hexIds);
  if (Object.getPrototypeOf(value) !== Object.prototype) return value;
  return Object.fromEntries(Object.entries(value).map(([key, entry]) => [key, hexIds(entry)]));
}

/**
 * The MikroORM find options of a read.
 * @param args - The read arguments.
 * @param context - The filter params of `database.withFilters`.
 * @returns Options that bypass the identity map, so each read returns current values.
 */
export function findOptions(args: ReadArgs, context?: FilterSettings): FindOptions<object> {
  const filters = filterOption(context, args.filters);
  return {
    disableIdentityMap: true,
    ...(filters === undefined ? {} : { filters: filters as never }),
    ...(args.populate === undefined ? {} : { populate: args.populate as never }),
    ...(args.orderBy === undefined ? {} : { orderBy: args.orderBy as never }),
  };
}

/**
 * Validates the `limit` of a rows read.
 * @param binding - The repository binding, for messages.
 * @param limit - The requested limit.
 * @returns The limit to use: 100 when it is left out.
 */
function rowLimit(binding: RepositoryBinding, limit: number | undefined): number {
  const value = limit ?? 100;
  if (!Number.isInteger(value) || value < 1 || value > 1_000)
    throw databaseError(
      "RELKIT_DB_PAGE",
      `${binding.record.name} findMany limit is invalid: use 1 to 1000`,
      binding.record.name,
    );
  return value;
}

/**
 * Builds the read methods.
 * @param binding - The entity and its session.
 * @returns `findOne`, `findOneOrFail`, `findMany` and `count`.
 */
function readMethods(binding: RepositoryBinding): RuntimeRepository {
  const { schema, session, record } = binding;
  const readOptions = (args: ReadArgs) => findOptions(args, binding.filters);
  // findNearest builds its own statement, so the active filters join its where.
  const nearestWhere = (args: NearestArgs) =>
    withActiveFilters(
      record,
      readFilter(args.where as FilterRecord | undefined, record.name),
      filterOption(binding.filters, (args as { filters?: FilterSettings }).filters),
    ) as FilterRecord;
  const findOne = async (args: ReadArgs) => {
    const where = readFilter(args.where, record.name);
    return session.read(async (em) => toRow(await em.findOne(schema, where, readOptions(args))));
  };
  return {
    findOne,
    findOneOrFail: async (args: ReadArgs) => {
      const row = await findOne(args);
      if (row === null)
        throw databaseError(
          "RELKIT_DB_NOT_FOUND",
          `${record.name} has no row that matches`,
          record.name,
        );
      return row;
    },
    findMany: async (args: ReadArgs = {}) => {
      if (args.page !== undefined || args.perPage !== undefined) return findPage(binding, args);
      const where = readFilter(args.where, record.name);
      return session.read(async (em) => {
        const options = {
          ...readOptions(args),
          limit: rowLimit(binding, args.limit),
          ...(args.offset === undefined ? {} : { offset: args.offset }),
        };
        return (await em.find(schema, where, options)).map((row) => toRow(row));
      });
    },
    count: async (args: ReadArgs = {}) => {
      const where = readFilter(args.where, record.name);
      return session.read((em) =>
        em.count(schema, where, {
          filters: (filterOption(binding.filters, args.filters) ?? {}) as never,
        }),
      );
    },
    findNearest: async (args: NearestArgs) => {
      if (session.dialect === "mongo") {
        const { findNearestMongo } = await import("./vector-mongo.js");
        return session.read((em) =>
          findNearestMongo(em, record, schema, {
            ...args,
            where: nearestWhere(args),
          }),
        );
      }
      if (session.dialect !== "postgres")
        throw databaseError(
          "RELKIT_DB_VECTOR_FIELD",
          `${record.name} findNearest needs a postgres() or mongo() entry`,
          record.name,
        );
      const { findNearest } = await import("./vector.js");
      return session.read((em) =>
        findNearest(em, record, schema, {
          ...args,
          where: nearestWhere(args),
        }),
      );
    },
  } as RuntimeRepository;
}

/**
 * Builds the built-in repository of one entity.
 * @param binding - The entity and its session.
 * @returns The frozen built-in repository.
 */
export function builtInRepository(binding: RepositoryBinding): RuntimeRepository {
  const view = binding.record.view;
  if (view === undefined)
    return Object.freeze({ ...readMethods(binding), ...lifecycleWrites(binding, writeMethods) });
  // A view is read-only; a materialized view also recomputes its rows.
  const { findOne, findOneOrFail, findMany, count } = readMethods(binding);
  const refresh = () =>
    binding.session.write(async (em) => {
      await (
        em as unknown as { refreshMaterializedView(entity: object): Promise<void> }
      ).refreshMaterializedView(binding.schema);
    });
  return Object.freeze({
    findOne: findOne!,
    findOneOrFail: findOneOrFail!,
    findMany: findMany!,
    count: count!,
    ...(view.kind === "materialized" ? { refresh } : {}),
  });
}

/**
 * Gives every built-in method RelKit's error for a failure of the ORM or the driver. The `extend`
 * methods are application code and are left as they are; the built-ins they call are covered.
 * @param repository - The built-in repository.
 * @param entity - The entity's name.
 * @returns The frozen repository with the same methods.
 */
function codedRepository(repository: RuntimeRepository, entity: string): RuntimeRepository {
  const coded: RuntimeRepository = {};
  for (const [method, run] of Object.entries(repository))
    coded[method] = (...args: unknown[]) =>
      withCodedFailure(`${entity} ${method}`, () => run(...args), { entity });
  return Object.freeze(coded);
}

/**
 * Builds an entity's repository with its `extend` methods, and a service-level `extend` after it.
 * With telemetry, the built-ins the `extend` callbacks receive are already traced, so a custom
 * method's span holds the spans of the built-ins it calls.
 * @param binding - The entity and its session.
 * @param serviceExtend - The service's `extend` callback for this entity.
 * @param telemetry - The service's telemetry.
 * @returns The frozen repository callers receive.
 */
export function bindRepository(
  binding: RepositoryBinding,
  serviceExtend?: (repo: object) => object,
  telemetry?: DatabaseTelemetry,
): RuntimeRepository {
  const plain = codedRepository(builtInRepository(binding), binding.record.name);
  const observe = (repository: RuntimeRepository) =>
    telemetry === undefined
      ? repository
      : observedRepository(repository, binding.record.name, telemetry);
  const base = observe(plain);
  const own = binding.record.extend?.(base) ?? {};
  const service = serviceExtend?.(base) ?? {};
  const added = observe({ ...own, ...service } as RuntimeRepository);
  return Object.freeze({ ...base, ...added }) as RuntimeRepository;
}
