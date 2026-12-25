import type { SourceLocation } from "../contracts/index.js";

/**
 * Named function member exposed by a service.
 * @remarks IDs and source locations follow the versioned graph contract.
 * @example const inspect = (value: ServiceMemberRef): void => { console.log(value); };
 */
export interface ServiceMemberRef {
  readonly name: string;
  readonly functionId: string;
}

/**
 * One entity of a database service in the graph.
 * @example const inspect = (value: DatabaseEntityMetadata): void => { console.log(value); };
 */
export interface DatabaseEntityMetadata {
  /** The repository name. */
  readonly name: string;
  /** The entity name. */
  readonly entity: string;
  /** The table name. */
  readonly table: string;
  /** Its fields and relations. */
  readonly fields: readonly {
    readonly name: string;
    readonly kind: string;
    readonly unique: boolean;
    readonly primary: boolean;
  }[];
  /** The names of its `extend` methods. */
  readonly methods: readonly string[];
  /**
   * For an entity of an import: the import that owns it. The application only reads it.
   * @experimental
   */
  readonly imported?: {
    readonly service: string;
    readonly package: string;
    readonly version: string;
    readonly key: string;
    readonly columns: readonly string[];
    /** Set for an entity of a service RelKit ships, which comes from no installed package. */
    readonly builtIn?: true;
  };
}

/**
 * What an imported service brings (design D26): its package, export, the entry bound to each
 * requirement, its variables by name, its hooks and its props. Only an import's node has it.
 * @experimental
 * @example const inspect = (value: ImportedServiceFacts): void => { console.log(value); };
 */
export interface ImportedServiceFacts {
  /** The package's npm name, such as `relkit-moyasar`. */
  readonly package: string;
  /** The installed version. */
  readonly version: string;
  /** The export's name in the package. */
  readonly export: string;
  /** Each requirement with the entry, or the database service, that serves it. */
  readonly bindings: readonly {
    readonly kind: string;
    readonly label: string;
    readonly entry: string;
  }[];
  /** The application variables it reads, by name; never their values. */
  readonly variables: readonly string[];
  /** Each hook, whether the export needs it, and whether the application writes it. */
  readonly hooks: readonly {
    readonly word: string;
    readonly required: boolean;
    readonly implemented: boolean;
  }[];
  /** The props, validated, with the export's defaults. */
  readonly props: Readonly<Record<string, unknown>>;
}

/**
 * Optional capability-specific service metadata.
 * @remarks IDs and source locations follow the versioned graph contract.
 * @example const inspect = (value: ServiceCapability): void => { console.log(value); };
 */
export type ServiceCapability =
  | {
      /** A database service of `relkit/database`: its entities, never an ORM object. */
      readonly kind: "database";
      readonly opensFrom: "database";
      readonly connection?: string;
      readonly default?: true;
      readonly entities: readonly DatabaseEntityMetadata[];
    }
  | {
      readonly kind: "better-auth";
      readonly basePath: string;
      readonly databaseServiceId: string;
      /** RelKit mounts the handler at `basePath`; false when a route mounts it, or nothing does. */
      readonly mount?: boolean;
      /** `custom` when the Better Auth instance brings its own database, else `relkit`. */
      readonly database?: "relkit" | "custom";
    };

/**
 * Named event member exposed by a service.
 * @remarks IDs and source locations follow the versioned graph contract.
 * @example const inspect = (value: ServiceEventRef): void => { console.log(value); };
 */
export interface ServiceEventRef {
  readonly name: string;
  readonly eventId: string;
}
/**
 * Named task member exposed by a service.
 * @remarks IDs and source locations follow the versioned graph contract.
 * @example const inspect = (value: ServiceTaskRef): void => { console.log(value); };
 */
export interface ServiceTaskRef {
  readonly name: string;
  readonly taskId: string;
}
/**
 * Named job member exposed by a service.
 * @remarks IDs and source locations follow the versioned graph contract.
 * @example const inspect = (value: ServiceJobRef): void => { console.log(value); };
 */
export interface ServiceJobRef {
  readonly name: string;
  readonly jobId: string;
}

/**
 * Service contract and its ordered member references.
 * @remarks IDs and source locations follow the versioned graph contract.
 * @example const inspect = (value: ServiceNode): void => { console.log(value); };
 */
export interface ServiceNode {
  readonly kind: "service";
  readonly id: string;
  readonly source: SourceLocation;
  readonly title?: string;
  readonly description?: string;
  readonly tags?: readonly string[];
  readonly functions: readonly ServiceMemberRef[];
  readonly events: readonly ServiceEventRef[];
  readonly tasks?: readonly ServiceTaskRef[];
  readonly jobs?: readonly ServiceJobRef[];
  readonly capability?: ServiceCapability;
  /**
   * Set when `importService` made this service.
   * @experimental
   */
  readonly imported?: ImportedServiceFacts;
}

/**
 * Ordered edge from a service to a function member.
 * @remarks IDs and source locations follow the versioned graph contract.
 * @example const inspect = (value: ExposesFunctionEdge): void => { console.log(value); };
 */
export interface ExposesFunctionEdge {
  readonly kind: "exposes-function";
  readonly from: string;
  readonly to: string;
  readonly member: string;
  readonly order: number;
}

/**
 * Ordered edge from a service to an event member.
 * @remarks IDs and source locations follow the versioned graph contract.
 * @example const inspect = (value: ExposesEventEdge): void => { console.log(value); };
 */
export interface ExposesEventEdge {
  readonly kind: "exposes-event";
  readonly from: string;
  readonly to: string;
  readonly member: string;
  readonly order: number;
}

/**
 * Ordered edge from a service to a task member.
 * @remarks IDs and source locations follow the versioned graph contract.
 * @example const inspect = (value: ExposesTaskEdge): void => { console.log(value); };
 */
export interface ExposesTaskEdge {
  readonly kind: "exposes-task";
  readonly from: string;
  readonly to: string;
  readonly member: string;
  readonly order: number;
}

/**
 * Ordered edge from a service to a job member.
 * @remarks IDs and source locations follow the versioned graph contract.
 * @example const inspect = (value: ExposesJobEdge): void => { console.log(value); };
 */
export interface ExposesJobEdge {
  readonly kind: "exposes-job";
  readonly from: string;
  readonly to: string;
  readonly member: string;
  readonly order: number;
}
