/** Acquires the general runtime and explicitly selected application services in one scope. */
import { Effect, Exit } from "effect";
import { observeExecution } from "relkit/contracts/operation";
import { createTestHttpClient, createTestObservability } from "./http.js";
import { createTestRuntime, type TestRuntimeOptions } from "./runtime.js";
import { bindTestEmails } from "./application-emails.js";
import { bindTestNotifications } from "./application-notifications.js";
import { bindTestPdfs } from "./application-pdfs.js";
import { bindTestRealtime } from "./application-realtime.js";
import { createApplicationRequest } from "./application-request.js";
import { resolveRuntimeEnv, validateRuntimeTimeout } from "./runtime-options.js";
import { copyTestProviderReplacements } from "./provider-replacements.js";
import { testProviderPlan, warnEarlierTestOptions } from "./application-test-providers.js";
import { TestApplicationHarness, TestApplicationPlatform } from "./application-platform.js";
import { cleanup } from "./application-cleanup.js";
import type { TestApplicationOptions } from "./application.types.js";
import { patchServiceTestValues } from "./service-test-values.js";

/** Validates configuration before loading application artifacts or acquiring resources. */
function validate(app: { readonly env: object }, options: TestRuntimeOptions): void {
  resolveRuntimeEnv({ app: app as NonNullable<TestRuntimeOptions["app"]>, ...options });
  validateRuntimeTimeout(options.closeTimeoutMs ?? 1_000);
  if (!Number.isFinite(options.startTimeMs ?? 0)) throw new TypeError("startTimeMs must be finite");
  copyTestProviderReplacements(options.providers);
}

/** Validates the switch that gives every entry its fake. */
function validateFakes(fakes: TestApplicationOptions["fakes"]): void {
  if (fakes !== undefined && fakes !== "all") throw new TypeError('fakes must be "all".');
}

/** Loads the declaration graph before native service acquisition. */
const load = Effect.fn("Testing.application.load")(function* (
  app: { readonly env: object },
  options: TestApplicationOptions,
) {
  const platform = yield* TestApplicationPlatform;
  const {
    projectRoot,
    bindingValues,
    resourceProviders,
    services,
    fakes,
    replace,
    props,
    hooks,
    ...runtimeOptions
  } = options;
  yield* Effect.try({
    try: () => (validate(app, runtimeOptions), validateFakes(fakes)),
    catch: (cause) => cause,
  });
  warnEarlierTestOptions(options);
  const root = projectRoot ?? process.cwd();
  const artifacts = yield* Effect.tryPromise({
    try: () => platform.artifacts(root),
    catch: (cause) => cause,
  });
  const routes = yield* Effect.tryPromise({
    try: () => platform.routes(root),
    catch: (cause) => cause,
  });
  return {
    platform,
    root,
    artifacts,
    routes,
    bindingValues,
    fakeAll: fakes === "all" || resourceProviders === "fake",
    strictFakes: fakes === "all",
    replace,
    services,
    runtimeOptions,
    serviceValues: {
      ...(props === undefined ? {} : { props }),
      ...(hooks === undefined ? {} : { hooks }),
    },
  };
});

/** Acquires runtime/provider resources, registering each release immediately. */
const acquireRuntime = Effect.fn("Testing.application.runtime")(function* (
  app: { readonly env: object },
  loaded: Effect.Success<ReturnType<typeof load>>,
  context: Record<string, unknown>,
  failures: unknown[],
) {
  const { artifacts, runtimeOptions, platform, bindingValues } = loaded;
  const registry = runtimeOptions.registry ?? artifacts?.registry;
  const runtime = yield* Effect.acquireRelease(
    Effect.try({
      try: () =>
        createTestRuntime({
          app: app as NonNullable<TestRuntimeOptions["app"]>,
          ...runtimeOptions,
          ...(registry === undefined ? {} : { registry }),
          context,
        }),
      catch: (cause) => cause,
    }),
    (value, exit) =>
      cleanup(() => value.close({ failed: Exit.isFailure(exit) }), failures, Exit.isFailure(exit)),
  );
  const plan = yield* Effect.try({
    try: () => testProviderPlan(app, artifacts, runtime.fakes, loaded),
    catch: (cause) => cause,
  });
  const providers = yield* Effect.acquireRelease(
    Effect.tryPromise({
      try: () =>
        platform.providers(
          artifacts,
          plan.replacements,
          bindingValues,
          runtime.fakes,
          loaded.fakeAll,
        ),
      catch: (cause) => cause,
    }),
    (value, exit) => cleanup(() => value?.release(), failures, Exit.isFailure(exit)),
  );
  return {
    runtime: bindTestRealtime(runtime, artifacts, providers, runtimeOptions.environment ?? "test"),
    fakes: plan.fakes(providers),
    providers,
  };
});

/** Native application work shares one scope and reverse-order cleanup policy. */
export const acquireApplication = Effect.fn("Testing.application.acquire")(
  function* (app: { readonly env: object }, options: TestApplicationOptions) {
    const loaded = yield* load(app, options);
    const context: Record<PropertyKey, unknown> = {};
    // A test's props and hooks reach every invocation's context; a package's own hooks also read
    // them from the clients, as `invokeFunction` takes them (design D21, Labs).
    patchServiceTestValues(context, loaded.serviceValues);
    const cleanupFailures: unknown[] = [];
    const acquired = yield* acquireRuntime(app, loaded, context, cleanupFailures);
    const runtime = acquired.runtime;
    if (loaded.serviceValues.hooks !== undefined)
      (runtime.fakes.clients as Record<string, unknown>)["hooks"] = loaded.serviceValues.hooks;
    // Imports among the targets join the database services they are bound to (Labs).
    const descriptors = Object.values(
      (loaded.runtimeOptions.registry ?? loaded.artifacts?.registry)?.targets ?? {},
    );
    const services = yield* Effect.acquireRelease(
      Effect.tryPromise({
        try: () =>
          (loaded.services ?? loaded.platform.services)(loaded.root, runtime.env, loaded.routes, {
            application: app,
            // A database service without a client opens from its entry's variables.
            values: { ...process.env, ...loaded.bindingValues },
            descriptors,
          }),
        catch: (cause) => cause,
      }),
      (value, exit) => cleanup(() => value.close(), cleanupFailures, Exit.isFailure(exit)),
    );
    const http = yield* Effect.acquireRelease(
      Effect.sync(() =>
        createTestHttpClient(
          createApplicationRequest(loaded.routes, runtime, services, context, options.context),
          { ...(options.logger === undefined ? {} : { logger: options.logger }) },
        ),
      ),
      (value, exit) => cleanup(() => value.close(), cleanupFailures, Exit.isFailure(exit)),
    );
    const notifications = yield* bindTestNotifications({
      artifacts: loaded.artifacts,
      descriptors,
      providers: acquired.providers,
      context,
      now: runtime.clock.currentTimeMs,
    });
    bindTestPdfs(loaded.artifacts, runtime.fakes, loaded.root);
    return TestApplicationHarness.of({
      value: Object.freeze({
        runtime,
        http,
        clock: runtime.clock,
        fakes: acquired.fakes,
        emails: bindTestEmails(loaded.artifacts, runtime.fakes),
        notifications,
        observability: createTestObservability(),
      }),
      cleanupFailures,
    });
  },
  (effect) => observeExecution("testing", "application.acquire", effect),
);
