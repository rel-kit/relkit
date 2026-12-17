/**
 * Types of an exported service (design D1, D6 and D7): what `exportService` takes and returns. A
 * package wraps one of its services with `exportService(service, options)` in the service's
 * `export.ts`; the options declare only what cannot be inferred from the service itself, which is the
 * `props` schema, the hooks the importing application implements, metadata, a narrower set of database
 * drivers and the development values the service runs with in its own project. Everything here is
 * Labs.
 */
import type { DatabaseDialect } from "../database/session.types.js";
import type { InferInput, InferOutput, StandardSchemaV1 } from "../schema/standard-schema.types.js";
import type { ServiceDescriptorAny } from "./define-service.types.js";

/**
 * The function a hook falls back to when the importer gives no implementation: a pure function of the
 * hook's input that runs without a context.
 * @typeParam Input - Validated input schema.
 * @typeParam Output - Output schema the result is validated against.
 * @experimental
 */
export type ExportHookDefault<Input extends StandardSchemaV1, Output extends StandardSchemaV1> = (
  input: InferOutput<Input>,
) => InferInput<Output> | Promise<InferInput<Output>>;

/**
 * What `exportService.hook` takes.
 * @typeParam Input - Schema of the value the package passes to the hook.
 * @typeParam Output - Schema of the value the hook returns.
 * @experimental
 */
export interface ExportHookOptions<
  Input extends StandardSchemaV1,
  Output extends StandardSchemaV1,
> {
  /** What the hook is for, shown to the importer beside the option. */
  readonly description: string;
  /** Schema of the value the package passes; the implementation receives its output. */
  readonly input: Input;
  /** Schema of the value the implementation returns; the package receives its output. */
  readonly output: Output;
  /** Used when the importer gives no implementation; a hook without one is required. */
  readonly default?: ExportHookDefault<Input, Output>;
}

/**
 * A hook declared with `exportService.hook`: a function the importing application writes and the
 * package calls as `context.hooks.<service>.<name>`.
 * @typeParam Input - Schema of the value the package passes.
 * @typeParam Output - Schema of the value the hook returns.
 * @typeParam Defaulted - Whether the hook has a default, which makes it optional for the importer.
 * @experimental
 */
export interface ExportHook<
  Input extends StandardSchemaV1 = StandardSchemaV1,
  Output extends StandardSchemaV1 = StandardSchemaV1,
  Defaulted extends boolean = boolean,
> {
  readonly kind: "export-hook";
  /** What the hook is for. */
  readonly description: string;
  /** Schema of the value the package passes. */
  readonly input: Input;
  /** Schema of the value the implementation returns. */
  readonly output: Output;
  /** The fallback, present only on a hook that has one. */
  readonly default: Defaulted extends true ? ExportHookDefault<Input, Output> : undefined;
}

/**
 * Any declared hook.
 * @experimental
 */
export type ExportHookAny = ExportHook<StandardSchemaV1, StandardSchemaV1, boolean>;

/**
 * The hooks an export declares, by the name a descriptor lists after the service's name.
 * @experimental
 */
export type ExportHookMap = Readonly<Record<string, ExportHookAny>>;

/**
 * An implementation of a hook: a function of the hook's validated input that returns its output.
 * @typeParam Hook - The declared hook.
 * @experimental
 */
export type ExportHookImplementation<Hook extends ExportHookAny> = (
  input: InferOutput<Hook["input"]>,
) => InferInput<Hook["output"]> | Promise<InferInput<Hook["output"]>>;

/**
 * The value of a props schema as the importer gives it: the schema's input type, or nothing when
 * the export declares no props.
 * @typeParam Props - The declared props schema.
 * @experimental
 */
export type ExportPropsInput<Props extends StandardSchemaV1 | undefined> =
  Props extends StandardSchemaV1 ? InferInput<Props> : Readonly<Record<string, never>>;

/**
 * The value of a props schema as handlers read it, with defaults applied: `context.props`.
 * @typeParam Props - The declared props schema.
 * @experimental
 */
export type ExportPropsOutput<Props extends StandardSchemaV1 | undefined> =
  Props extends StandardSchemaV1 ? InferOutput<Props> : Readonly<Record<string, never>>;

/**
 * Values the service runs with in its own project (design D6), never part of the contract.
 * @typeParam Props - The declared props schema.
 * @typeParam Hooks - The declared hooks.
 * @experimental
 */
export interface ExportDevValues<
  Props extends StandardSchemaV1 | undefined,
  Hooks extends ExportHookMap,
> {
  /** Props for `relkit dev` and tests that give none. */
  readonly props?: Partial<ExportPropsInput<Props>>;
  /** Hook implementations for `relkit dev` and tests that give no replacement. */
  readonly hooks?: { readonly [Name in keyof Hooks]?: ExportHookImplementation<Hooks[Name]> };
}

/**
 * The database options of an export: the drivers it supports, which may only narrow what its
 * entities' features allow (`RELKIT_SERVICE_EXPORT_DRIVER_WIDENED`).
 * @experimental
 */
export interface ExportDatabaseOptions {
  /** The drivers to support, a subset of the inferred ones. */
  readonly drivers?: readonly DatabaseDialect[];
}

/**
 * What `exportService` takes besides the service.
 * @typeParam Props - Schema of the props the importer supplies.
 * @typeParam Hooks - The hooks the importer implements.
 * @experimental
 */
export interface ExportServiceOptions<
  Props extends StandardSchemaV1 | undefined = undefined,
  Hooks extends ExportHookMap = Readonly<Record<never, never>>,
> {
  /** One sentence on what the service does, for the contract and `relkit service info`. */
  readonly description?: string;
  /** Schema of JSON-serialisable values the importer supplies, read as `context.props`. */
  readonly props?: Props;
  /** Functions the importer writes and the package calls. */
  readonly hooks?: Hooks;
  /** A narrower set of database drivers than the entities allow. */
  readonly database?: ExportDatabaseOptions;
  /** Values for running in the package's own project. */
  readonly dev?: ExportDevValues<Props, Hooks>;
}

/**
 * The default export of a service's `export.ts`: the service, with what an importer must supply.
 * @typeParam Service - The wrapped service descriptor.
 * @typeParam Props - Schema of the props.
 * @typeParam Hooks - The declared hooks.
 * @experimental
 */
export interface ExportedServiceDescriptor<
  Service extends ServiceDescriptorAny = ServiceDescriptorAny,
  Props extends StandardSchemaV1 | undefined = StandardSchemaV1 | undefined,
  Hooks extends ExportHookMap = ExportHookMap,
> {
  readonly kind: "exported-service";
  /** The wrapped service. */
  readonly service: Service;
  /** One sentence on what the service does. */
  readonly description: string | undefined;
  /** Schema of the props; undefined when the export takes none. */
  readonly props: Props;
  /** The declared hooks; empty when there are none. */
  readonly hooks: Hooks;
  /** The narrowed database drivers, when given. */
  readonly database: ExportDatabaseOptions | undefined;
  /** Development values; read only in the package's own project. */
  readonly dev: ExportDevValues<Props, Hooks>;
}

/**
 * Any exported service.
 * @experimental
 */
export type ExportedServiceAny = ExportedServiceDescriptor<
  ServiceDescriptorAny,
  StandardSchemaV1 | undefined,
  ExportHookMap
>;

/**
 * `exportService` with its hook builder.
 * @experimental
 */
export interface ExportService {
  /**
   * Wraps a service for use in other applications.
   * @param service - The service of this folder.
   * @param options - Props, hooks, metadata, drivers and development values.
   * @returns A frozen exported service, the default export of `export.ts`.
   */
  <
    const Service extends ServiceDescriptorAny,
    Props extends StandardSchemaV1 | undefined = undefined,
    const Hooks extends ExportHookMap = Readonly<Record<never, never>>,
  >(
    service: Service,
    options?: ExportServiceOptions<Props, Hooks>,
  ): ExportedServiceDescriptor<Service, Props, Hooks>;
  /** Declares a hook; see {@link ExportHookBuilder}. */
  readonly hook: ExportHookBuilder;
}

/**
 * `exportService.hook`: declares a hook, which is optional for the importer when it has a default.
 * @experimental
 */
export interface ExportHookBuilder {
  /**
   * Declares a hook with a default.
   * @param options - Description, input and output schemas and the default.
   * @returns A frozen hook the importer may leave out.
   */
  <Input extends StandardSchemaV1, Output extends StandardSchemaV1>(
    options: ExportHookOptions<Input, Output> & {
      readonly default: ExportHookDefault<Input, Output>;
    },
  ): ExportHook<Input, Output, true>;
  /**
   * Declares a hook without a default.
   * @param options - Description and input and output schemas.
   * @returns A frozen hook the importer must implement.
   */
  <Input extends StandardSchemaV1, Output extends StandardSchemaV1>(
    options: ExportHookOptions<Input, Output>,
  ): ExportHook<Input, Output, false>;
}
