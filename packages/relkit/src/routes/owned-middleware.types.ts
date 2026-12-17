/**
 * Types of middleware a service owns and of mounting it by name (design D16, Labs). A service's
 * `middleware/` folder defines middleware without a path; a file in `src/routes/middleware/` mounts it
 * at a path by its name, `<service>.<word>`, which `Relkit.Names.Middleware` types once `relkit check`
 * writes the registry. `http.from` reads the data the named middleware provides through the mount.
 */
import type { DescriptorBase } from "../contracts/index.js";
import type { StandardSchemaV1 } from "../schema/index.js";
import type { DeclaredClientList } from "./declared-clients.types.js";
import type { MiddlewareHandler } from "./define-middleware.types.js";

/**
 * Middleware a service owns: defined without a path in `src/services/<name>/middleware/`, listed in
 * the service's `middleware`, and run only where a middleware file mounts it by name.
 * @typeParam Id - Stored ID.
 * @typeParam Provided - Data the middleware provides to `http.from`.
 * @experimental
 * @example const descriptor: OwnedMiddlewareDescriptor = defineMiddleware({ handler });
 */
export interface OwnedMiddlewareDescriptor<
  Id extends string = string,
  Provided = never,
> extends DescriptorBase<"middleware", Id> {
  /** Middleware a service owns has no path; a mount gives it one. */
  readonly path?: never;
  readonly handler: MiddlewareHandler<any, any>;
  /** Names whose clients the handler receives, when the middleware declares them. */
  readonly dependencies?: DeclaredClientList;
  /** Schema of the data the middleware provides to `http.from`. */
  readonly provides?: StandardSchemaV1;
  /** Phantom type of the provided data, read by `http.from`. */
  readonly __provides?: Provided;
}

/**
 * Middleware a service owns, mounted at a path by its name from `src/routes/middleware/`.
 * @typeParam Name - The mounted middleware's name, such as `"posthog.track"`.
 * @typeParam Provided - Data the named middleware provides, read by `http.from` through the mount.
 * @experimental
 * @example const descriptor: MountedMiddlewareDescriptor<"posthog.track"> = defineMiddleware("*", "posthog.track");
 */
export interface MountedMiddlewareDescriptor<
  Name extends string = string,
  Provided = never,
> extends DescriptorBase<"middleware", string> {
  readonly path: string;
  /** Name of the middleware a service owns that runs at this path. */
  readonly target: Name;
  /** Phantom type of the named middleware's provided data, read by `http.from`. */
  readonly __provides?: Provided;
}

/** The registered names that can name owned middleware: those of the form `<service>.<word>`. */
type DottedNames = Extract<keyof Relkit.Names.Middleware, `${string}.${string}`>;

/**
 * Names `defineMiddleware(path, name)` accepts: the names of middleware services own, or any
 * `<service>.<word>` before `relkit check` first writes the registry.
 * @experimental
 * @example const name: OwnedMiddlewareName = "posthog.track";
 */
export type OwnedMiddlewareName = [DottedNames] extends [never]
  ? `${string}.${string}`
  : DottedNames;

/**
 * The data the middleware registered under a name provides; nothing for an unknown name.
 * @typeParam Name - A middleware name.
 * @experimental
 * @example type Tenant = ProvidedByMiddlewareName<"posthog.track">;
 */
export type ProvidedByMiddlewareName<Name extends string> =
  Name extends keyof Relkit.Names.Middleware ? ProvidedBy<Relkit.Names.Middleware[Name]> : never;

/** The data a middleware descriptor provides; nothing when it declares none. */
type ProvidedBy<Descriptor> = Descriptor extends { readonly __provides?: infer Provided }
  ? NonNullable<Provided>
  : never;
