/**
 * RelKit's Better Auth adapter over a `relkit/database` service, built on Better Auth's
 * `createAdapterFactory`. Each call resolves the database context it runs on: inside a function,
 * the invocation's session, so auth writes join its transaction; for a request to the `/api/auth`
 * mount, a session of its own, where each write commits on its own. It registers Better Auth's
 * schema check, which compares the tables Better Auth expects with the database's.
 */
import type { BetterAuthOptions } from "better-auth";
import { betterAuthSchemaHelpers } from "./better-auth-core.js";

/** The database a Better Auth service runs on when it is a `relkit/database` service. */
export interface RelkitAuthDatabase {
  readonly kind: "relkit-database";
  /** The database context of the current call: the invocation's when there is one. */
  readonly current: () => object;
}

/**
 * Wraps a database context resolver for `activateBetterAuthService`.
 * @param current - Returns the context of the current call.
 * @returns The database handle the auth service runs on.
 */
export function relkitAuthDatabase(current: () => object): RelkitAuthDatabase {
  return Object.freeze({ kind: "relkit-database", current });
}

/**
 * Whether a value is a `relkit/database` handle.
 * @param value - The database the auth service was given.
 * @returns True for {@link relkitAuthDatabase}'s result.
 */
export function isRelkitAuthDatabase(value: unknown): value is RelkitAuthDatabase {
  return (
    value !== null &&
    typeof value === "object" &&
    Reflect.get(value, "kind") === "relkit-database" &&
    typeof Reflect.get(value, "current") === "function"
  );
}

/** A `where` entry as Better Auth's adapter factory passes it. */
interface CleanedWhere {
  readonly field: string;
  readonly value?: unknown;
  readonly operator?: string | undefined;
  readonly connector?: "AND" | "OR" | undefined;
}

/** One condition as a MikroORM filter. */
function condition({ field, value, operator = "eq" }: CleanedWhere): object {
  switch (operator) {
    case "eq":
      return { [field]: value };
    case "ne":
      return { [field]: { $ne: value } };
    case "lt":
    case "lte":
    case "gt":
    case "gte":
      return { [field]: { [`$${operator}`]: value } };
    case "in":
      return { [field]: { $in: value } };
    case "not_in":
      return { [field]: { $nin: value } };
    case "contains":
      return { [field]: { $like: `%${String(value)}%` } };
    case "starts_with":
      return { [field]: { $like: `${String(value)}%` } };
    case "ends_with":
      return { [field]: { $like: `%${String(value)}` } };
    default:
      throw new TypeError(`The RelKit auth adapter has no rule for the operator "${operator}"`);
  }
}

/** Better Auth's `where` list as one MikroORM filter: the AND entries, and any OR entries as one group. */
function filter(where: readonly CleanedWhere[] | undefined = []): object {
  if (where.length === 0) return {};
  const and = where.filter((entry) => entry.connector !== "OR").map(condition);
  const or = where.filter((entry) => entry.connector === "OR").map(condition);
  return or.length === 0 ? { $and: and } : { $and: [...and, { $or: or }] };
}

/**
 * Builds the adapter for one Better Auth instance.
 * @param database - The database handle.
 * @param options - The instance's options; `advanced.database.generateId: "serial"` selects numeric ids.
 * @returns Better Auth's `database` option.
 */
export async function relkitAdapter(database: RelkitAuthDatabase, options: BetterAuthOptions) {
  const { createAdapterFactory } = await import("better-auth/adapters");
  // Loaded on activation so importing the package root stays light during `relkit check`.
  const { databaseTables } = await import("relkit/database/server");
  const schema = await betterAuthSchemaHelpers();
  const tables = () => databaseTables(database.current());
  const generateId: unknown = Reflect.get(options.advanced?.database ?? {}, "generateId");
  const factory = createAdapterFactory({
    config: {
      adapterId: "relkit-database",
      adapterName: "RelKit database",
      supportsJSON: true,
      supportsDates: true,
      supportsBooleans: true,
      supportsNumericIds: generateId === "serial",
      supportsArrays: true,
      transaction: false,
    },
    // Better Auth's method types are generic over the row; RelKit returns plain rows.
    adapter: (): never =>
      ({
        create: async ({ model, data }: { model: string; data: Record<string, unknown> }) =>
          tables().create(model, data) as never,
        findOne: async ({ model, where }: { model: string; where: CleanedWhere[] }) =>
          tables().findOne(model, filter(where)) as never,
        findMany: async (args: {
          model: string;
          where?: CleanedWhere[] | undefined;
          limit?: number | undefined;
          offset?: number | undefined;
          sortBy?: { field: string; direction: "asc" | "desc" } | undefined;
        }) =>
          tables().findMany(args.model, filter(args.where), {
            ...(args.limit === undefined ? {} : { limit: args.limit }),
            ...(args.offset === undefined ? {} : { offset: args.offset }),
            ...(args.sortBy === undefined
              ? {}
              : { orderBy: { [args.sortBy.field]: args.sortBy.direction } }),
          }) as never,
        count: async ({ model, where }: { model: string; where?: CleanedWhere[] | undefined }) =>
          tables().count(model, filter(where)),
        update: async (args: { model: string; where: CleanedWhere[]; update: object }) =>
          tables().update(args.model, filter(args.where), args.update as never) as never,
        updateMany: async (args: { model: string; where: CleanedWhere[]; update: object }) =>
          tables().updateMany(args.model, filter(args.where), args.update as never),
        delete: async ({ model, where }: { model: string; where: CleanedWhere[] }) => {
          await tables().deleteMany(model, filter(where));
        },
        deleteMany: async ({ model, where }: { model: string; where: CleanedWhere[] }) =>
          tables().deleteMany(model, filter(where)),
      }) as never,
  });
  return (adapterOptions: BetterAuthOptions) => {
    const adapter = factory(adapterOptions);
    // Better Auth checks a custom adapter's schema only when the adapter registers a check.
    schema.registerSchemaCheck(
      adapter,
      schema.createSchemaCheck(
        async () =>
          schema.diffSchema(schema.getExpectedSchema(adapterOptions), await tables().shapes()),
        "database",
      ),
    );
    return adapter;
  };
}
