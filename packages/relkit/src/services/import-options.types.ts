/**
 * The options of `importService` (design D10 and D18, Labs), read from the type of a built export:
 * one key per requirement kind, typed by the entries the application declares for that kind; the
 * props the export's schema takes; an implementation of each hook; renames of its environment
 * variables; access rules for its functions; and the folder of each sibling it calls. A kind no
 * entry can serve is typed as the contract's message, so the compiler error shows what to add.
 */
import type { AccessRule } from "../contracts/access.types.js";
import type { BindingValueRef } from "../provider/protocol.types.js";
import type { FunctionContext, FunctionDependencies } from "../functions/function-context.types.js";
import type { InferInput, InferOutput, StandardSchemaV1 } from "../schema/standard-schema.types.js";
import type { ExportContract, ExportedService } from "./export-contract.types.js";
import type { Fit } from "./import-fit.types.js";
import type { ServicesKey } from "./import-siblings.types.js";
import type {
  ExportHookAny,
  ExportPropsInput,
  ExportedServiceAny,
} from "./export-service.types.js";

/** The contract of a built export, or `never` for an export without one in its type. */
type ContractOf<Exported> =
  Exported extends ExportedService<infer Contract, ExportedServiceAny> ? Contract : never;

/** The entry names the application declares for a kind, from the generated registry. */
type EntryNames<Kind extends string, Connections> = Connections extends {
  readonly [Key in Kind]: infer Name extends string;
}
  ? Name
  : never;

/** The option key and connection kind of a requirement kind: `storage` is served by `bucket` entries. */
type ConnectionKey<Kind extends string> = Kind extends keyof ConnectionKeys
  ? ConnectionKeys[Kind]
  : Kind;

/** The requirement kinds whose option key differs from the kind. */
interface ConnectionKeys {
  readonly storage: "bucket";
  readonly jobs: "job";
  readonly events: "event";
}

/** Database entries whose driver the export supports; an entry of unknown driver is kept. */
type Supported<Name extends string, Drivers, Allowed> = Name extends keyof Drivers
  ? Drivers[Name] extends Allowed
    ? Name
    : never
  : Name;

/** The entries that can serve a kind: for `database`, only those on a driver the export runs on. */
type Serving<
  Contract extends ExportContract,
  Kind extends string,
  Connections,
  Drivers,
> = Kind extends "database"
  ? Supported<EntryNames<Kind, Connections>, Drivers, Contract["drivers"][number]>
  : EntryNames<ConnectionKey<Kind>, Connections>;

/** The message the contract gives for a kind, or a generic one. */
type MessageOf<
  Contract extends ExportContract,
  Kind extends string,
> = Contract["messages"] extends {
  readonly [Key in Kind]: infer Message extends string;
}
  ? Message
  : `${Contract["service"]} needs a ${Kind} provider. Add one to relkit.config.ts.`;

/** The requirements of a contract by kind, each with its labels. */
type Requirements<Contract extends ExportContract> = {
  readonly [
    Requirement in Contract["requirements"][number] as Requirement["kind"]
  ]: Requirement["labels"][number];
};

/** The value of one kind's key: one entry for every label, or an entry per label. */
type KindValue<Label extends string, Name extends string> = [Exclude<Label, "default">] extends [
  never,
]
  ? Name
  : Name | { readonly [Key in Label]: Name };

/** The keys a kind gives: its entry, required or optional by the rule of D10. */
type KindKeys<Contract extends ExportContract, Connections, Drivers> = {
  readonly [
    Kind in keyof Requirements<Contract> & string as Fit<
      Serving<Contract, Kind, Connections, Drivers>,
      MessageOf<Contract, Kind>
    >["required"] extends true
      ? ConnectionKey<Kind>
      : never
  ]: KindValue<
    Requirements<Contract>[Kind] & string,
    Fit<Serving<Contract, Kind, Connections, Drivers>, MessageOf<Contract, Kind>>["value"]
  >;
} & {
  readonly [
    Kind in keyof Requirements<Contract> & string as Fit<
      Serving<Contract, Kind, Connections, Drivers>,
      MessageOf<Contract, Kind>
    >["required"] extends true
      ? never
      : ConnectionKey<Kind>
  ]?: KindValue<
    Requirements<Contract>[Kind] & string,
    Fit<Serving<Contract, Kind, Connections, Drivers>, MessageOf<Contract, Kind>>["value"]
  >;
};

/**
 * Runs a hook's default with a value of its input schema and returns its validated output; only a
 * hook with a default gives it.
 * @typeParam Hook - The declared hook.
 * @experimental
 */
export type ImportHookNext<Hook extends ExportHookAny> = (
  input: InferInput<Hook["input"]>,
) => Promise<InferOutput<Hook["output"]>>;

/**
 * The application's implementation of a hook: the clients it lists, and a handler of the hook's
 * validated input that returns its output. The handler of a hook with a default receives `next`.
 * @typeParam Hook - The declared hook.
 * @typeParam Dependencies - What the handler uses of the application.
 * @experimental
 */
export interface ImportHookImplementation<
  Hook extends ExportHookAny,
  Dependencies extends FunctionDependencies = {},
> {
  /** The application's members the handler uses, as a function lists them. */
  readonly dependencies?: Dependencies;
  /** Returns the hook's output for its input. */
  readonly handler: undefined extends Hook["default"]
    ? (
        input: InferOutput<Hook["input"]>,
        relkit: FunctionContext<Dependencies>,
      ) => InferInput<Hook["output"]> | Promise<InferInput<Hook["output"]>>
    : (
        input: InferOutput<Hook["input"]>,
        relkit: FunctionContext<Dependencies>,
        next: ImportHookNext<Hook>,
      ) => InferInput<Hook["output"]> | Promise<InferInput<Hook["output"]>>;
}

/** The hooks key: required with every hook that has no default, optional otherwise. */
type HookKeys<Hooks extends HookRecord, Dependencies> = keyof RequiredHooks<Hooks> extends never
  ? { readonly hooks?: HookMap<Hooks, Dependencies> }
  : { readonly hooks: HookMap<Hooks, Dependencies> };

/** An export's hooks by word. */
type HookRecord = Readonly<Record<string, ExportHookAny>>;

/** Each hook without a default, which the application must implement. */
type RequiredHooks<Hooks extends HookRecord> = {
  readonly [
    Word in keyof Hooks as undefined extends Hooks[Word]["default"] ? Word : never
  ]: unknown;
};

/**
 * One implementation per hook given, its handler typed from that hook's own `dependencies`; a word
 * the export does not declare is `never`.
 */
type HookMap<Hooks extends HookRecord, Dependencies> = {
  readonly [Word in keyof Dependencies]: Word extends keyof Hooks
    ? ImportHookImplementation<
        Hooks[Word],
        Dependencies[Word] extends FunctionDependencies ? Dependencies[Word] : {}
      >
    : never;
} & RequiredHooks<Hooks>;

/**
 * Every hook optional with loose dependencies: the hook map of options written as a type, where no
 * call infers what each hook lists.
 * @typeParam Exported - `typeof` the export.
 * @experimental
 */
export type ImportHookDependencies<Exported> = Exported extends { readonly hooks: infer Hooks }
  ? { readonly [Word in keyof Hooks]?: FunctionDependencies }
  : {};

/** The props key: required when the schema requires a value, optional otherwise. */
type PropsKey<Props> = Props extends StandardSchemaV1
  ? {} extends ExportPropsInput<Props>
    ? { readonly props?: ExportPropsInput<Props> }
    : { readonly props: ExportPropsInput<Props> }
  : { readonly props?: Readonly<Record<string, never>> };

/** The words of the export's public functions: the ones `access` may guard. */
type FunctionWords<Contract extends ExportContract> = Contract["members"] extends {
  readonly function: readonly (infer Member)[];
}
  ? Member extends { readonly name: `${string}.${infer Word}`; readonly exposure: "public" }
    ? Word
    : never
  : never;

/** The variables of the export, by the name the package reads. */
type EnvNames<Contract extends ExportContract> = Contract["env"][number]["name"];

/**
 * What `importService` takes for a built export.
 * @typeParam Exported - `typeof` the export.
 * @typeParam Connections - The entry names per kind; the generated registry's by default.
 * @typeParam Drivers - The driver of each database entry; the generated registry's by default.
 * @typeParam Folders - Each import's folder with its package and export; the registry's by default.
 * @typeParam Dependencies - What each hook's handler lists; `importService` infers it per call.
 * @experimental
 */
export type ImportOptions<
  Exported,
  Connections = Relkit.ApplicationConnections,
  Drivers = Relkit.DatabaseDrivers,
  Folders = Relkit.ImportedFolders,
  Dependencies = ImportHookDependencies<Exported>,
> = [ContractOf<Exported>] extends [never]
  ? ImportOptionsAny
  : KindKeys<ContractOf<Exported>, Connections, Drivers> &
      ServicesKey<ContractOf<Exported>, Folders> &
      PropsKey<Exported extends { readonly props: infer Props } ? Props : undefined> &
      HookKeys<
        Exported extends { readonly hooks: infer Hooks extends HookRecord } ? Hooks : {},
        Dependencies
      > & {
        /** Variables the package reads under another name in this application, with their kind. */
        readonly env?: { readonly [Name in EnvNames<ContractOf<Exported>>]?: BindingValueRef };
        /** Who may call each of the export's functions, by its word. */
        readonly access?: { readonly [Word in FunctionWords<ContractOf<Exported>>]?: AccessRule };
      };

/**
 * The options of an export whose type carries no contract: every key, loosely typed.
 * @experimental
 */
export interface ImportOptionsAny {
  readonly props?: Readonly<Record<string, unknown>>;
  readonly hooks?: Readonly<
    Record<string, ImportHookImplementation<ExportHookAny, FunctionDependencies>>
  >;
  readonly env?: Readonly<Record<string, BindingValueRef>>;
  readonly access?: Readonly<Record<string, AccessRule>>;
  readonly services?: Readonly<Record<string, string>>;
  readonly [kind: string]: unknown;
}
