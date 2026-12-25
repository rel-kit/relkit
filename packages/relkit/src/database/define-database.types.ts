/**
 * The types of `defineDatabase` and of the database context a function receives. `Database<S>`
 * maps each registered entity to its repository, with its own `extend` methods and the service's,
 * and adds `transaction`. Removed options are typed as messages, so passing one fails to
 * type-check with the text that says what replaced it.
 */
import type { DescriptorBase } from "../contracts/descriptor.types.js";
import type { ConnectionName } from "../contracts/profile.types.js";
import type { AnyEntity, Simplify } from "./entity.types.js";
import type { EntityRepository, ExtendCheck, Repository } from "./repository.types.js";
import type { SqlStatement } from "./sql.types.js";
import type { ViewKind } from "./define-entity.types.js";
import type { ServiceFilterParams } from "./entity-filters.types.js";
import type { ViewRepository } from "./define-view.types.js";
import type { HasObjectId } from "./query-builder.types.js";
import type { ImportedRepositories } from "./imported-entities.types.js";

/** The entities a service registers, by repository name. */
export type EntityMap = Readonly<Record<string, AnyEntity>>;

/**
 * Service-level `extend` callbacks, by repository name, inferred back to the methods each returns.
 * @typeParam Entities - The registered entities.
 * @typeParam Extend - The methods per repository name.
 */
export type ServiceExtend<Entities extends EntityMap, Extend> = {
  readonly [K in keyof Extend]: (
    repo: Repository<Entities[K & keyof Entities]>,
  ) => Extend[K] & ExtendCheck<Entities[K & keyof Entities]>;
};

/**
 * The entities of a service, checked against what their database holds. An entity with an ObjectId
 * key opens only on a `mongo()` entry, which runs no SQL, so a view beside it is typed as a message.
 * Where the types cannot tell the database, opening the service refuses with `RELKIT_DB_VIEW_DIALECT`.
 * @typeParam Entities - The registered entities.
 */
export type EntitiesCheck<Entities extends EntityMap> = true extends {
  [K in keyof Entities]: HasObjectId<Entities[K]>;
}[keyof Entities]
  ? {
      readonly [
        K in keyof Entities as Entities[K] extends { readonly view: ViewKind } ? K : never
      ]: "A view runs SQL: a service of a mongo() entry holds no view. Read the entity with the repository methods.";
    }
  : unknown;

/** A removed option, typed as the message that replaces it. */
type Removed<Message extends string> = Message;

/**
 * The options of `defineDatabase`.
 * @typeParam Entities - The registered entities.
 * @typeParam Extend - The service-level `extend` callbacks.
 */
export interface DefineDatabaseOptions<Entities extends EntityMap, Extend> {
  /** The entities, by repository name; not empty. A view needs a SQL database. */
  readonly entities: Entities & EntitiesCheck<Entities>;
  /**
   * The `database` entry of `defineApp` the service opens from; without it, the entry `default`,
   * else the only one.
   */
  readonly connection?: ConnectionName<"database">;
  /** Makes this service `context.database` when the application has several. */
  readonly default?: boolean;
  readonly id?: string;
  /** Extra or replaced methods for entities the application does not own. */
  readonly extend?: ServiceExtend<Entities, Extend>;
  /** Removed: the service opens from its `database` entry. */
  readonly client?: Removed<"client is removed: the database service opens from its `database` entry in defineApp, such as database: { default: postgres() }">;
  /** Removed with `client`. */
  readonly dispose?: Removed<"dispose is removed: RelKit closes the connection of the `database` entry">;
  /** Removed: entities replace the table schema. */
  readonly schema?: Removed<"schema is removed: register entities with entities: { users: User }">;
  /** Removed: methods move into the entity's `extend`. */
  readonly models?: Removed<"models is removed: add methods with extend on defineEntity">;
  /** Removed: replacements move into `extend`. */
  readonly overrides?: Removed<"overrides is removed: replace a method under its own name in extend">;
}

/** The graph capability of a database service. */
export interface DatabaseCapability {
  readonly kind: "database";
  /** The service opens from a `database` entry. */
  readonly opensFrom: "database";
  /** The entry it names, when it names one. */
  readonly connection?: string;
  /** Whether it is `context.database`. */
  readonly default?: true;
  /** The registered entities, without ORM objects. */
  readonly entities: readonly DatabaseEntityNode[];
}

/** One entity in the graph. */
export interface DatabaseEntityNode {
  /** The repository name. */
  readonly name: string;
  /** The entity name. */
  readonly entity: string;
  /** The table name. */
  readonly table: string;
  /** The plain fields and relations. */
  readonly fields: readonly {
    readonly name: string;
    readonly kind: string;
    readonly unique: boolean;
    readonly primary: boolean;
  }[];
  /** The names of its `extend` methods. */
  readonly methods: readonly string[];
  /** For a view: how it is stored and the entities its query reads, the view's edges. */
  readonly view?: { readonly kind: ViewKind; readonly reads: readonly string[] };
  /** The import that added it, for an entity of an imported service (Labs). */
  readonly imported?: {
    readonly service: string;
    readonly package: string;
    readonly version: string;
    readonly key: string;
    /** The columns of its plain fields, which the check compares to the migration snapshot. */
    readonly columns: readonly string[];
    /** Set for an entity of a service RelKit ships, which comes from no installed package. */
    readonly builtIn?: true;
  };
}

/**
 * A database service declaration.
 * @typeParam Entities - The registered entities.
 * @typeParam Extend - The service-level `extend` callbacks.
 */
export interface DatabaseService<
  Entities extends EntityMap = EntityMap,
  Extend = {},
> extends DescriptorBase<"service", string> {
  readonly capability: DatabaseCapability;
  /** Type-level entities and extensions; never present at run time. */
  readonly "~database"?: { readonly entities: Entities; readonly extend: Extend };
}

/** The repository of one registered entity with the service's `extend` on top; a view's reads only. */
type ServiceRepository<E, M> = E extends { readonly view: ViewKind }
  ? ViewRepository<E>
  : [M] extends [never]
    ? EntityRepository<E>
    : Simplify<Omit<EntityRepository<E>, keyof M> & M>;

/**
 * The database context of a service: one repository per entity and `transaction`.
 * @typeParam S - The service.
 */
export type Database<S> =
  S extends DatabaseService<infer Entities, infer Extend>
    ? {
        readonly [K in keyof Entities]: ServiceRepository<
          Entities[K],
          K extends keyof Extend ? Extend[K] : never
        >;
      } & ImportedRepositories<S> & {
          /**
           * Runs the callback in a transaction; its repositories, and their `extend` methods, use it.
           * A transaction inside another one runs in a savepoint.
           */
          transaction<Value>(run: (tx: Database<S>) => Promise<Value> | Value): Promise<Value>;
          /**
           * Runs a statement built with `sql`, in the session's transaction and its own savepoint
           * when there is one; values are bound as parameters. Like the bulk methods, it skips change
           * tracking, and later reads return current values.
           */
          query<Row>(statement: SqlStatement<Row>): Promise<Row[]>;
          /**
           * The same database, on the same session and transaction, with filter params on every
           * repository call: `false` turns a filter off, `true` on, an object on with its params.
           * The names and params are those the service's entities declare.
           */
          withFilters(params: ServiceFilterParams<Entities>): Database<S>;
          /** Removed: an entity's payload schemas are on the entity. */
          readonly zodSchemas: "zodSchemas is removed: use Entity.schema.insert, Entity.schema.update or Entity.schema.row";
        }
    : never;

declare global {
  namespace Relkit {
    /** Maps a database service declared under `dependencies.databases` to its context. */
    interface DatabaseContexts<Service> {
      readonly database: Service extends DatabaseService<any, any> ? Database<Service> : never;
    }
  }
}
