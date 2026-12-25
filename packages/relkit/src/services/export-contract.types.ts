/**
 * The contract of an exported service (design D3, Labs): what the library build of a package records
 * about each export as data in `dist/` and as a literal type on the built `export.ts`. It holds no
 * value of a variable and nothing of the development host.
 */
import type { EntityDescription } from "../database/entity-description.js";
import type { ExportedServiceAny } from "./export-service.types.js";

/**
 * A mount the package's own files suggest (design D16).
 * @experimental
 */
export type ExportSuggestedMount =
  | {
      readonly kind: "middleware";
      /** The owned middleware, `<service>.<word>`. */
      readonly target: string;
      /** The path the package's middleware file mounts it at, such as `*`. */
      readonly path: string;
    }
  | {
      readonly kind: "route";
      /** The function the route calls, `<service>.<word>`. */
      readonly target: string;
      /** The HTTP method, such as `POST`. */
      readonly method: string;
      /** Relative to `/<service>`. */
      readonly path: string;
      /** The route's own options that are set: `auth`, `rateLimit`, `maxBodyBytes`, `timeoutMs`, `stream`. */
      readonly options: Readonly<Record<string, unknown>>;
    };

/**
 * One environment variable the service reads, with its kind from the package's `defineEnv`.
 * @experimental
 */
export interface ExportEnvVariable {
  /** The variable's name, such as `MOYASAR_SECRET_KEY`. */
  readonly name: string;
  /** Its kind in `defineEnv`, such as `secret-string`. */
  readonly type: string;
  /** Whether it holds a secret. */
  readonly sensitive: boolean;
  /** Whether the importing app must set it: it has no default, or it holds a secret. */
  readonly required: boolean;
  /** Its default, for a variable that holds no secret; a secret's default never leaves the package. */
  readonly default?: unknown;
  /** The values a `literal` variable allows. */
  readonly values?: readonly (string | number | boolean)[];
}

/**
 * One hook of the contract, with JSON Schemas of its input and output.
 * @experimental
 */
export interface ExportContractHook {
  /** What the hook is for. */
  readonly description: string;
  /** Whether the importer must implement it: it has no default. */
  readonly required: boolean;
  /** JSON Schema of what the package passes. */
  readonly input: unknown;
  /** JSON Schema of what the hook returns. */
  readonly output: unknown;
}

/**
 * The contract of one exported service: what it needs from the importing app and what it offers.
 * `relkit build` writes it with sorted keys, so two builds of the same sources match byte for byte.
 * @experimental
 */
export interface ExportContract {
  /** The contract's own format, `1`. */
  readonly formatVersion: number;
  /** `name` and `version` from the package's `package.json`. */
  readonly package: { readonly name: string; readonly version: string };
  /** The RelKit version that built it. */
  readonly relkit: string;
  /** The service's name. */
  readonly service: string;
  /** The `description` given to `exportService`; null without one. */
  readonly description: string | null;
  /** Members by kind, each with its name and, for functions, its exposure. */
  readonly members: Readonly<
    Record<string, readonly { readonly name: string; readonly exposure?: string }[]>
  >;
  /** What the app must provide, by kind; labels come from `connection`, else `default`. */
  readonly requirements: readonly { readonly kind: string; readonly labels: readonly string[] }[];
  /** The database drivers the service runs on. */
  readonly drivers: readonly string[];
  /** The environment variables the service reads. */
  readonly env: readonly ExportEnvVariable[];
  /** JSON Schema of the props; null when the export takes none. */
  readonly props: unknown;
  /** The hooks the app writes, by word. */
  readonly hooks: Readonly<Record<string, ExportContractHook>>;
  /** The entities of the service's `entities/` folder. */
  readonly entities: readonly ExportEntity[];
  /** The middleware the service owns, `<service>.<word>`. */
  readonly middleware: readonly string[];
  /** The mounts the package's own route and middleware files suggest. */
  readonly mounts: readonly ExportSuggestedMount[];
  /** The other exported services of the package that this one uses. */
  readonly siblings: readonly string[];
  /** The message an importer's option type shows for each requirement kind it cannot serve. */
  readonly messages: Readonly<Record<string, string>>;
}

/**
 * One entity of an export (design D13): as `defineEntity` declares it, with the key the package's
 * database service registers it under, which is its accessor inside the import.
 * @experimental
 */
export interface ExportEntity extends EntityDescription {
  /** The registered key, such as `payments` for `context.database.payments`. */
  readonly key: string;
}

declare const contractType: unique symbol;

/**
 * An exported service as the library build declares it: the export, with its contract in the type.
 * @typeParam Contract - The contract, as a literal type.
 * @typeParam Export - The export's own type.
 * @experimental
 */
export type ExportedService<
  Contract extends ExportContract = ExportContract,
  Export extends ExportedServiceAny = ExportedServiceAny,
  Entities = {},
> = Export & { readonly [contractType]?: Contract; readonly "~entities"?: Entities };

/**
 * The contract of a built export, read from its type: requirements, drivers, variables, props,
 * hooks and messages in one hover.
 * @typeParam Exported - `typeof` a built export.
 * @experimental
 */
export type RequirementsOf<Exported> =
  Exported extends ExportedService<infer Contract, ExportedServiceAny>
    ? Pick<Contract, "requirements" | "drivers" | "env" | "props" | "hooks" | "messages">
    : never;

/**
 * The entity a built entity module exports, which the declaration of a built `export.ts` maps under
 * each registered key, so an import's generated types reach it.
 * @typeParam Module - The module's namespace type.
 * @experimental
 */
export type EntityOfModule<Module> = {
  [Name in keyof Module]: Module[Name] extends { readonly kind: "entity" } ? Module[Name] : never;
}[keyof Module];

/** A descriptor of a kind, which it carries itself or on its reference. */
type OfKind<Kind extends string> =
  { readonly kind: Kind } | { readonly ref: { readonly kind: Kind } };

/**
 * The member a built module exports, which the declaration of a built `export.ts` maps under
 * `"<kind>:<word>"`, so an import's generated types reach it: the export named by its word, else the
 * one of its kind, as the member is found when it runs.
 * @typeParam Module - The module's namespace type.
 * @typeParam Kind - The member's kind, such as `function`.
 * @typeParam Word - The member's name after the service's, such as `charge`.
 * @experimental
 */
export type MemberOfModule<Module, Kind extends string, Word extends string> = Module extends {
  readonly [Key in Word]: infer Member extends OfKind<Kind>;
}
  ? Member
  : {
      [Name in keyof Module]: Module[Name] extends OfKind<Kind> ? Module[Name] : never;
    }[keyof Module];
