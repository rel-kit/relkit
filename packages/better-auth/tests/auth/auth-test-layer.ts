/** Substitutes SDK construction at the production AuthService Layer boundary.
 * Test scopes own managed auth runtimes; callable metadata remains native-shaped.
 */
import type { Auth } from "better-auth";
import { Effect, Layer, ManagedRuntime } from "effect";
import { AuthFactory, makeAuthFactory } from "../../src/auth.factory.js";
import { authServiceLayer } from "../../src/auth.service.js";
import type { AuthConfiguration } from "../../src/auth.types.js";
import { relkitAuthDatabase } from "../../src/relkit-adapter.js";
import type { AuthFactoryOutcome, NativeAuthStubOptions } from "./auth-test.types.js";

/**
 * Substitutes deterministic SDK construction at the production service boundary.
 * @param configuration - Explicit database/path/options retained by the service.
 * @param outcome - Lazy factory success, failure or defect controlled by the test.
 * @returns Same AuthService contract without constructing hidden production auth.
 */
export function authTestLayer(configuration: AuthConfiguration, outcome: AuthFactoryOutcome) {
  return authServiceLayer(configuration).pipe(
    Layer.provide(
      Layer.succeed(
        AuthFactory,
        makeAuthFactory(() => outcome),
      ),
    ),
  );
}

/**
 * Builds only the native SDK properties exercised by the auth boundary tests.
 * @param options - Test-controlled SDK work and initialization Promise.
 * @returns Opaque SDK stand-in; no real provider or auth adapter is acquired.
 * @remarks The assertion represents the external SDK's opaque context/plugin types.
 * Tests validate callable forwarding and metadata rather than pretend to decode them.
 */
export function nativeAuthStub(options: NativeAuthStubOptions = {}): Auth<any> {
  const handler = options.handler ?? (async () => new Response("ok"));
  const session = Object.assign(options.session ?? (async () => null), {
    path: "/get-session",
    options: { method: "GET" },
  });
  return {
    handler,
    fetch: handler,
    api: { getSession: session, extraEndpoint: session },
    options: { basePath: "/api/auth" },
    $ERROR_CODES: {},
    $context: options.context ?? Promise.resolve({}),
  } as unknown as Auth<any>;
}

/**
 * A `relkit/database` handle whose context is never read: the substituted factory builds no tables.
 * @returns Database handle borrowed by auth.
 */
export function authTestDatabase() {
  return Effect.sync(() => relkitAuthDatabase(() => ({})));
}

/** Owns the substituted Auth Layer until the enclosing test scope closes.
 * @param configuration - Database and route borrowed by the real auth service.
 * @param outcome - Controlled native SDK acquisition.
 * @returns Scoped managed runtime with the production AuthService boundary.
 */
export function managedTestAuth(configuration: AuthConfiguration, outcome: AuthFactoryOutcome) {
  return Effect.acquireRelease(
    Effect.sync(() => ManagedRuntime.make(authTestLayer(configuration, outcome))),
    (runtime) => Effect.promise(() => runtime.dispose()),
  );
}
