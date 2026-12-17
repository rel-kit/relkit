/**
 * `exportService` and `exportService.hook` (design D1, D6 and D7, Labs). A package's
 * `src/services/<name>/export.ts` default-exports `exportService(service, options)`: the service of
 * the folder, the `props` schema the importer fills, the hooks it implements, metadata, an optional
 * narrower set of database drivers and the development values the service runs with in its own
 * project. The result is a frozen, branded record; the compiler reads it from the evaluated module and
 * infers everything else (requirements, variables, entities) from the service's graph. Validation
 * runs as an observed Effect; the synchronous adapters throw a `TypeError` with its message.
 */
import { Effect } from "effect";
import { deepFreezeEffect } from "../contracts/index.js";
import type { StandardSchemaV1 } from "../schema/standard-schema.types.js";
import type { ServiceDescriptorAny } from "./define-service.types.js";
import {
  EXPORT_HOOK,
  isRecord,
  validateExportOptionsEffect,
  validateHookOptionsEffect,
} from "./export-service-validation.js";
import type {
  ExportHook,
  ExportHookAny,
  ExportHookDefault,
  ExportHookMap,
  ExportHookOptions,
  ExportedServiceAny,
  ExportedServiceDescriptor,
  ExportService,
  ExportServiceOptions,
} from "./export-service.types.js";
import { recordExportedService } from "./export-runtime.js";
import { observeService, runServiceSync } from "./service-observability.js";

/**
 * The brand `exportService` puts on its result, read by `isExportedService` and the compiler.
 * @experimental
 */
export const EXPORTED_SERVICE: unique symbol = Symbol.for("relkit.exportedService");

/**
 * Declares a hook in Effect.
 * @param options - Description, input and output schemas and an optional default.
 * @returns An Effect of the frozen, branded hook, or `ServiceValidationError`.
 * @example
 * ```ts
 * import { Effect } from "effect";
 * import { s } from "relkit/schema";
 * import { exportHookEffect } from "relkit/services";
 * const getCustomer = Effect.runSync(
 *   exportHookEffect({ description: "The customer.", input: s.string(), output: s.string() }),
 * );
 * ```
 * @experimental
 */
export const exportHookEffect = Effect.fn("Services.exportHook")(function* (options: unknown) {
  return yield* observeService(
    "export.hook",
    Effect.gen(function* () {
      yield* validateHookOptionsEffect(options);
      const { description, input, output } = options as ExportHookAny;
      const fallback = (options as { readonly default?: ExportHookAny["default"] }).default;
      const hook = { kind: "export-hook", description, input, output, default: fallback };
      Object.defineProperty(hook, EXPORT_HOOK, { value: true, enumerable: false });
      return yield* deepFreezeEffect(hook as ExportHookAny);
    }),
  );
});

/**
 * Wraps a service for use in other applications, in Effect.
 * @param service - The service of the folder that holds `export.ts`.
 * @param options - Props, hooks, metadata, drivers and development values.
 * @returns An Effect of the frozen exported service, or `ServiceValidationError`.
 * @example
 * ```ts
 * import { Effect } from "effect";
 * import { defineService, exportServiceEffect } from "relkit/services";
 * const exported = Effect.runSync(exportServiceEffect(defineService({ id: "moyasar" })));
 * ```
 * @experimental
 */
export const exportServiceEffect = Effect.fn("Services.export")(function* (
  service: unknown,
  options: unknown = {},
) {
  return yield* observeService(
    "export.define",
    Effect.gen(function* () {
      yield* validateExportOptionsEffect(service, options);
      const given = options as ExportServiceOptions<StandardSchemaV1 | undefined, ExportHookMap>;
      const exported = {
        kind: "exported-service",
        service: service as ServiceDescriptorAny,
        description: given.description,
        props: given.props,
        hooks: given.hooks ?? {},
        database: given.database,
        dev: given.dev ?? {},
      };
      Object.defineProperty(exported, EXPORTED_SERVICE, { value: true, enumerable: false });
      const frozen = yield* deepFreezeEffect(exported as ExportedServiceAny);
      // The engine reads props and dev hooks of the service from here (design D6).
      recordExportedService(frozen);
      return frozen;
    }),
  );
});

/**
 * Declares a hook: a function the importing application writes and the package calls as
 * `context.hooks.<service>.<name>`. A hook with a `default` is optional for the importer.
 * @param options - Description, input and output schemas and an optional default.
 * @returns A frozen hook.
 * @throws TypeError naming the field that is missing or malformed.
 * @example
 * ```ts
 * import { s } from "relkit/schema";
 * import { exportService } from "relkit/services";
 * const getCustomer = exportService.hook({
 *   description: "Returns the customer to charge for an order.",
 *   input: s.object({ orderId: s.string() }),
 *   output: s.object({ email: s.string() }),
 * });
 * ```
 * @experimental
 */
function hook<Input extends StandardSchemaV1, Output extends StandardSchemaV1>(
  options: ExportHookOptions<Input, Output> & {
    readonly default: ExportHookDefault<Input, Output>;
  },
): ExportHook<Input, Output, true>;
function hook<Input extends StandardSchemaV1, Output extends StandardSchemaV1>(
  options: ExportHookOptions<Input, Output>,
): ExportHook<Input, Output, false>;
function hook(options: unknown): ExportHookAny {
  return runServiceSync(exportHookEffect(options));
}

/**
 * Wraps the service of this folder for use in other applications; the default export of
 * `src/services/<name>/export.ts`. Declare only what cannot be inferred: `props`, `hooks`, a
 * `description`, a narrower `database.drivers` and `dev` values.
 * @param service - The service of the folder that holds `export.ts`.
 * @param options - Props, hooks, metadata, drivers and development values.
 * @returns A frozen exported service.
 * @throws TypeError naming the option that is malformed.
 * @example
 * ```ts
 * import { s } from "relkit/schema";
 * import { defineService, exportService } from "relkit/services";
 * const moyasar = defineService({ id: "moyasar" });
 * const getCustomer = exportService.hook({
 *   description: "Returns the customer to charge for an order.",
 *   input: s.object({ orderId: s.string() }),
 *   output: s.object({ email: s.string() }),
 * });
 * const exported = exportService(moyasar, {
 *   props: s.object({ currency: s.string().default("SAR") }),
 *   hooks: { getCustomer },
 *   dev: { hooks: { getCustomer: async () => ({ email: "dev@example.com" }) } },
 * });
 * ```
 * @experimental
 */
export const exportService: ExportService = Object.assign(
  <
    const Service extends ServiceDescriptorAny,
    Props extends StandardSchemaV1 | undefined = undefined,
    const Hooks extends ExportHookMap = Readonly<Record<never, never>>,
  >(
    service: Service,
    options?: ExportServiceOptions<Props, Hooks>,
  ): ExportedServiceDescriptor<Service, Props, Hooks> =>
    runServiceSync(exportServiceEffect(service, options)) as ExportedServiceDescriptor<
      Service,
      Props,
      Hooks
    >,
  { hook },
);

/**
 * Whether a value was made by `exportService`.
 * @param value - Candidate value, such as the default export of an `export.ts`.
 * @returns True for an exported service.
 * @example
 * ```ts
 * import { defineService, exportService, isExportedService } from "relkit/services";
 * isExportedService(exportService(defineService({ id: "moyasar" }))); // true
 * ```
 * @experimental
 */
export function isExportedService(value: unknown): value is ExportedServiceAny {
  return (
    isRecord(value) && (value as { readonly [EXPORTED_SERVICE]?: true })[EXPORTED_SERVICE] === true
  );
}
