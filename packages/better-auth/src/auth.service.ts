/** Owns native authentication acquisition, handler calls and API dispatch.
 * The database owner retains release authority; auth never disposes it.
 */
import type { Auth, BetterAuthOptions } from "better-auth";
import { Context, Effect, Layer, Schema } from "effect";
import { AuthFailure } from "./auth.errors.js";
import { AuthFactory, authFactoryLiveLayer } from "./auth.factory.js";
import { AuthBasePath } from "./auth.schemas.js";
import { checkAuthSchema } from "./auth-schema.js";
import type { AuthConfiguration, AuthDatabase, AuthServiceInterface } from "./auth.types.js";
import { checkNativeAuthDependencies } from "./dependencies.js";
import { nativeCall, observeSpecializedOperation } from "./native-call.js";
import { redactSpecializedTrace } from "./trace-redaction.js";
import { handleWithValidationDetail } from "./validation-detail.js";
import { relkitAdapter } from "./relkit-adapter.js";

/**
 * Native auth service; each method admits DB work and retains SDK completion.
 * @see {@link authServiceLayer} for ownership and a checked composition example.
 */
export class AuthService extends Context.Service<AuthService, AuthServiceInterface>()(
  "relkit/AuthService",
) {}

/**
 * Acquires authentication against a borrowed `relkit/database` service using a supplied factory.
 * @param configuration - Auth options, database owner and filesystem route prefix.
 * @returns A lazy layer providing AuthService; failures retain native causes.
 * @remarks SDK initialization finishes before the layer is built.
 * This layer never disposes the database. Provide AuthFactory to substitute SDK creation.
 * @example
 * ```ts
 * import { Effect } from "effect";
 * import { AuthService, authLiveLayer, type AuthConfiguration } from "@relkit/better-auth";
 * async function handleAuth(configuration: AuthConfiguration): Promise<Response> {
 *   const program = Effect.flatMap(AuthService, (auth) => auth.handler(new Request("http://localhost/api/auth/session")));
 *   return Effect.runPromise(program.pipe(Effect.provide(authLiveLayer(configuration))));
 * }
 * ```
 */
export function authServiceLayer(configuration: AuthConfiguration) {
  return Layer.effect(
    AuthService,
    observeSpecializedOperation(
      "auth.acquire",
      acquireAuth(configuration).pipe(Effect.uninterruptible),
    ),
  );
}

/** Awaits native plugin initialization before the service is ready. */
function acquireAuth(configuration: AuthConfiguration) {
  return Effect.gen(function* () {
    yield* Schema.decodeUnknownEffect(AuthBasePath)(configuration.basePath).pipe(
      Effect.mapError(
        () =>
          new AuthFailure({
            operation: "auth.acquire",
            cause: new TypeError(`Invalid Better Auth base path "${configuration.basePath}"`),
          }),
      ),
    );
    const factory = yield* AuthFactory;
    yield* checkNativeAuthDependencies();
    const {
      database: ownDatabase,
      basePath: _basePath,
      ...options
    } = configuration.options as BetterAuthOptions;
    const native = yield* factory.create({
      ...options,
      basePath: configuration.basePath,
      database: ownDatabase ?? (yield* defaultDatabase(configuration.database, options)),
    });
    // Better Auth starts async plugin initialization eagerly; retain the borrow until it settles.
    const context = yield* nativePromise("auth.acquire", () => native.$context);
    // Better Auth only logs a schema mismatch here and fails every request later; fail now instead.
    yield* checkAuthSchema(context);
    return createService(native);
  });
}

/** Builds the default adapter over the application's `relkit/database` service. */
function defaultDatabase(database: AuthDatabase | undefined, authOptions: BetterAuthOptions) {
  return Effect.gen(function* () {
    if (database === undefined)
      return yield* new AuthFailure({
        operation: "auth.acquire",
        cause: new TypeError(
          "Better Auth needs a database: set database in its options or add a database service.",
        ),
      });
    return yield* nativePromise("auth.acquire", () => relkitAdapter(database, authOptions));
  });
}

/** Applies the same observation and redaction boundary to both native call surfaces. */
function createService(native: Auth<any>): AuthServiceInterface {
  const service = AuthService.of({
    handler: Effect.fn("AuthService.handler")((request) =>
      observeSpecializedOperation(
        "auth.handler",
        nativePromise("auth.handler", () => handleWithValidationDetail(native, request)),
      ),
    ),
    api: Effect.fn("AuthService.api")((method, args) => {
      const operation = method === "getSession" ? "auth.session" : "auth.api";
      return observeSpecializedOperation(
        operation,
        nativePromise(operation, () =>
          Reflect.apply(Reflect.get(native.api, method), native.api, args),
        ),
      );
    }),
  });
  // The adapter must enclose Effect.fn's outer named span as well as its body.
  const protectedService = AuthService.of({
    handler: (request) => redactSpecializedTrace(service.handler(request)),
    api: (method, args) => redactSpecializedTrace(service.api(method, args)),
  });
  nativeInstances.set(protectedService, native);
  return protectedService;
}

// Raw SDK callables remain private; the public service only exposes admitted effects.
const nativeInstances = new WeakMap<AuthServiceInterface, Auth<any>>();

/**
 * Projects a raw SDK instance only at the server's guarded compatibility boundary.
 * @param service - Layer-acquired authentication service.
 * @returns Private native instance for constructing the admitted public SDK proxy.
 * @throws TypeError When a service implementation has no native compatibility view.
 * @internal
 */
export function authNativeOf(service: AuthServiceInterface): Auth<any> {
  const native = nativeInstances.get(service);
  if (native === undefined)
    throw new TypeError("Auth service has no native compatibility instance");
  return native;
}

/**
 * Builds the production authentication service with the native Better Auth factory.
 * @param configuration - Explicit options and an acquired borrowed database.
 * @returns A lazy, substitutable service layer; see authServiceLayer for composition.
 * @see {@link authServiceLayer} for the checked execution and ownership example.
 */
export function authLiveLayer(configuration: AuthConfiguration) {
  return authServiceLayer(configuration).pipe(Layer.provide(authFactoryLiveLayer));
}

/**
 * Bridges an uncancellable SDK Promise until it settles.
 * @typeParam A - Native SDK success value.
 * @param operation - Bounded authentication operation name.
 * @param execute - Lazy SDK call, including synchronous exceptions.
 * @returns A lazy effect with typed SDK failure; interruption resumes after completion.
 */
function nativePromise<A>(operation: string, execute: () => A | PromiseLike<A>) {
  return nativeCall(operation, execute);
}
