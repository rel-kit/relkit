/**
 * The shapes the auth entity generator reads and writes. `AuthTable` and `AuthField` are the
 * parts of Better Auth's `getAuthTables` result the fixed mapping rules use (design decision 10);
 * every other attribute (`sortable`, `validator`, `transform`, `onUpdate`, `returned`, `input`,
 * `defaultValue`) is applied by Better Auth in JavaScript and maps to nothing.
 */

/** A foreign key of one Better Auth field. */
export interface AuthReference {
  /** The referenced model key, such as `user`. */
  readonly model: string;
  /** The referenced field, normally `id`. */
  readonly field: string;
  /** The delete rule; absent means `cascade`, as Better Auth's own migrator writes. */
  readonly onDelete?: string;
}

/** One field of a Better Auth table. */
export interface AuthField {
  /** `string`, `number`, `boolean`, `date`, `json`, `string[]`, `number[]` or a list of enum values. */
  readonly type: unknown;
  /** `false` makes the column nullable. */
  readonly required?: boolean;
  /** The field alone is a unique key. */
  readonly unique?: boolean;
  /** The column has an index. */
  readonly index?: boolean;
  /** A `number` stored as a 64-bit integer. */
  readonly bigint?: boolean;
  /** The pinned column name. */
  readonly fieldName?: string;
  /** The foreign key, when the field references another table. */
  readonly references?: AuthReference;
}

/** One table of `getAuthTables`. */
export interface AuthTable {
  /** The table name. */
  readonly modelName: string;
  /** The fields by Better Auth field name. */
  readonly fields: Readonly<Record<string, AuthField>>;
  /** Composite indexes the table declares. */
  readonly indexes?: readonly {
    readonly fields: readonly string[];
    readonly unique?: boolean;
    readonly name?: string;
  }[];
}

/** What the generator needs besides the tables. */
export interface AuthEntitiesOptions {
  /** `advanced.database.generateId: "serial"`: integer ids and integer reference columns. */
  readonly numericIds: boolean;
  /** The config file the header names, such as `better-auth.ts`. */
  readonly configFile: string;
}

/** One generated entity, for the command's summary and the stale check. */
export interface AuthEntitySummary {
  /** The entity name, such as `AuthUser`. */
  readonly name: string;
  /** The table name. */
  readonly table: string;
  /** The field names, relations included, without `id`. */
  readonly fields: readonly string[];
}

/** The generated file. */
export interface AuthEntitiesOutput {
  /** The TypeScript source of `auth.entities.ts`. */
  readonly source: string;
  /** The schema hash written in the header. */
  readonly hash: string;
  /** Each entity, in table order. */
  readonly entities: readonly AuthEntitySummary[];
}
