/** Describes the owned test application and replaceable acquisition platform.
 * Generic contracts retain existing runtime environment/context semantics without a native auth or database SDK edge.
 */
import type { JsonValue } from "relkit/contracts";
import type { TestRuntimeOptions, TestRuntime, TestClock } from "./runtime.js";
import type { TestHttpClient, TestObservability } from "./http.js";
import type { loadTestApplicationArtifacts } from "./application-registry.js";
import type { loadTestRoutes } from "./application-routes.js";
import type { activateTestProviders } from "./provider-replacements.js";
import type { TestServiceActivator } from "./application-services.types.js";
import type { TestServiceHooks, TestServiceProps } from "./service-test-values.js";
import type { TestProviderReplacements } from "./provider-replacements.types.js";
import type {
  TestApplicationFakes,
  TestReplacements,
} from "./application-entry-replacements.types.js";

/** Explicit test application project, environment and native platform inputs. */
export type TestApplicationOptions = Omit<TestRuntimeOptions, "app" | "providers"> & {
  /** Directory of the application to load. Defaults to the current working directory. */
  readonly projectRoot?: string;
  /** Values for the names that provider bindings reference, such as `CACHE_URL`. */
  readonly bindingValues?: Readonly<Record<string, JsonValue>>;
  /** `"all"` gives every entry its test fake: storage, cache, events, jobs, channels and agent
   * state. An entry with no fake, such as a model, fails the start; give it one with `replace`. */
  readonly fakes?: "all";
  /** Replacements by configuration key and entry name, such as `{ storage: { assets: fake } }` or
   * `{ providers: { email: { marketing: fake } } }`. */
  readonly replace?: TestReplacements;
  /** @deprecated Use `fakes: "all"`. `"fake"` gives each binding without a replacement a test fake. */
  readonly resourceProviders?: "configured" | "fake";
  /** @deprecated Use `replace`, keyed as `defineApp` is. Replacements by capability and profile. */
  readonly providers?: TestProviderReplacements;
  /** Starts the application's services for the test, such as its database and auth. */
  readonly services?: TestServiceActivator;
  /** Props by service name, replacing the export's `dev` props in a package's own project, or an
   * import's props in an application, for every invocation of the test application. Each is
   * validated against the export's schema with its defaults. Labs: can change in any release. */
  readonly props?: TestServiceProps;
  /** Hook replacements by service name, then hook word, in place of the `dev` implementation or the
   * default in a package's own project, or an import's implementation in an application. Labs: can
   * change in any release. */
  readonly hooks?: TestServiceHooks;
};

/** Owned compiled test application, direct HTTP facade and complete release boundary. */
export interface TestApplication {
  readonly runtime: TestRuntime;
  readonly http: TestHttpClient;
  readonly clock: TestClock;
  /** Fake sources, and each entry's fake by configuration key: `fakes.storage.assets`. */
  readonly fakes: TestApplicationFakes;
  /** Every email the application sent, kept in memory and never sent. */
  readonly emails: import("./application-emails.js").TestEmails;
  /** Delivers the notifications that are due and reads what was sent. Labs: can change in any
   * release. */
  readonly notifications: import("./application-notifications.types.js").TestNotifications;
  readonly observability: TestObservability;
  readonly close: () => Promise<void>;
}

/** Replaceable application acquisition operations used by the owning service Layer. */
export interface ApplicationPlatform {
  readonly artifacts: typeof loadTestApplicationArtifacts;
  readonly routes: typeof loadTestRoutes;
  readonly providers: typeof activateTestProviders;
  readonly services: TestServiceActivator;
}

/** Effect-owned application request workflow and native application state. */
export interface ApplicationHarness {
  readonly value: Omit<TestApplication, "close">;
  readonly cleanupFailures: unknown[];
}
