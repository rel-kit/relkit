/** Native application service ownership and replaceable activation dependencies. */
import type { HttpAuthRuntime } from "relkit/runtime-hono";
import type { TestRoute } from "./application-routes.js";
import type { TestRuntime, TestRuntimeOptions } from "./runtime.types.js";

/** Uses the existing generic runtime's environment contract without an SDK dependency. */
export type ServiceEnvironment = TestRuntime["env"];

/** Acquired owner-specific authorities; auth borrows the sole database. */
export interface TestApplicationServices {
  readonly context: NonNullable<TestRuntimeOptions["context"]>;
  readonly auth?: HttpAuthRuntime;
  readonly authHandler?: (request: Request) => Promise<Response>;
  /** Where the auth handler is mounted: its route's base path, or the service's own. */
  readonly authBasePath?: string;
  readonly close: () => Promise<void>;
}

/** Explicit capability helper selected before application acquisition. */
export type TestServiceActivator = (
  root: string,
  env: ServiceEnvironment,
  routes: readonly TestRoute[],
  entries?: TestServiceEntries,
) => Promise<TestApplicationServices>;

/** The application and variable values a database service without a client opens from. */
export interface TestServiceEntries {
  readonly application: unknown;
  readonly values: Readonly<Record<string, unknown>>;
  /** The bound descriptors, whose imports are bound to the database services (Labs). */
  readonly descriptors?: readonly unknown[];
}
