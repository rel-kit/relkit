/** Selected database-only test acquisition; authentication SDKs are never imported. */
import { getDescriptorIdentity } from "relkit/invocation";
import { activateDrizzleService } from "@relkit/drizzle";
import { Context, Effect, Layer, ManagedRuntime } from "effect";
import { runExecutionPromise } from "relkit/contracts/operation";
import { nativeServiceError } from "./application-errors.js";
import { loadApplicationServices, soleNativeService } from "./application-service-discovery.js";
import { disposeTestingOwner, testingLoggerLayer } from "./testing-owner.js";
import type {
  TestApplicationServices,
  TestServiceActivator,
  ServiceEnvironment,
  TestServiceEntries,
} from "./application-services.types.js";
import { entryConnection } from "./application-database-entry.js";
import { openRelkitTestDatabases } from "./application-database-services.js";

/** Database authority whose acquisition scope belongs to the application owner. */
class DrizzleTestServices extends Context.Service<
  DrizzleTestServices,
  Omit<TestApplicationServices, "close">
>()("relkit/testing/DrizzleServices") {}

/** Acquires the sole database and releases it exactly once with the returned owner. */
export const activateDrizzleTestServices: TestServiceActivator = async (
  root,
  env,
  _routes,
  entries,
) => {
  const owner = ManagedRuntime.make(
    Layer.effect(DrizzleTestServices, acquire(root, env, entries)).pipe(
      Layer.provideMerge(testingLoggerLayer()),
    ),
  );
  try {
    const services = await runExecutionPromise(owner, DrizzleTestServices);
    let closing: Promise<void> | undefined;
    return Object.freeze({ ...services, close: () => (closing ??= disposeTestingOwner(owner)) });
  } catch (error) {
    await disposeTestingOwner(owner);
    throw error;
  }
};

/** Acquires native work in the surrounding Layer's scope. */
function acquire(root: string, env: ServiceEnvironment, entries?: TestServiceEntries) {
  return Effect.gen(function* () {
    const declarations = yield* loadApplicationServices(root);
    if (soleNativeService(declarations, "better-auth") !== undefined)
      return yield* Effect.fail(
        new Error("Authentication tests require @relkit/testing/better-auth"),
      );
    const declaration = soleNativeService(declarations, "drizzle");
    if (declaration === undefined) {
      // An application on relkit/database gets its test databases here too.
      const databases = yield* Effect.acquireRelease(
        Effect.tryPromise({
          try: () => openRelkitTestDatabases(declarations, entries),
          catch: nativeServiceError,
        }),
        (opened) => Effect.promise(() => opened.close()),
      );
      return { context: databases.context };
    }
    const instrumentation = yield* Effect.context<never>();
    const database = yield* Effect.acquireRelease(
      Effect.tryPromise({
        try: () =>
          activateDrizzleService(declaration as Parameters<typeof activateDrizzleService>[0], env, {
            isolated: true,
            instrumentation,
            ...entryConnection(declaration, entries),
          }),
        catch: nativeServiceError,
      }),
      (active) => Effect.promise(() => active.close()),
    );
    return {
      context: {
        database: database.context,
        databases: { [getDescriptorIdentity(declaration as object)]: database.context },
      },
    };
  });
}
