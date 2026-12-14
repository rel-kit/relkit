/**
 * A test application whose graph binds storage, cache, email, job and model entries, started
 * through the real provider activation with a substituted platform, so the `fakes` and `replace`
 * options can be checked without a generated project. The application passes `entries` as
 * `defineApp` records them: category entries under `providers.<category>`.
 */
import { Effect, Layer } from "effect";
import { GRAPH_VERSION } from "relkit/contracts";
import { defineEnv } from "relkit/config";
import type { ApplicationGraph, ProviderBindingNode, ProviderCapability } from "relkit/graph";
import {
  TestApplicationHarness,
  TestApplicationPlatform,
  testApplicationLayer,
} from "../../src/application.js";
import { activateTestProviders } from "../../src/provider-replacements.js";
import type { TestApplicationOptions } from "../../src/application.js";

const FEATURES: readonly ProviderCapability[] = ["bucket", "cache", "job"];
const source = { file: "relkit.config.ts", line: 1, column: 1 } as const;

/** The entries of the category-form application. */
export const CATEGORY_ENTRIES = {
  storage: { assets: ["bucket"] },
  cache: { requests: ["cache", "realtime", "agent-state"] },
  "providers.email": { transactional: ["email"], marketing: ["email"] },
  "providers.jobs": { default: ["job"] },
};

/** The entries of an application that keeps the flat `providers` map. */
export const FLAT_ENTRIES = {
  storage: { assets: ["bucket"] },
  providers: { email: ["email"], default: ["job"] },
};

/**
 * Builds one provider binding node.
 * @param capability - Its capability.
 * @param profile - Its profile: the entry's key.
 * @returns The node.
 */
function binding(capability: ProviderCapability, profile: string): ProviderBindingNode {
  return {
    kind: "provider",
    id: `provider.${capability}.${profile}`,
    source,
    capability,
    profile,
    adapter: {
      integrationId: "missing",
      adapterId: "missing",
      protocolVersion: 1,
      behavior: {},
      connectionContract: {},
      connection: {},
      features: [],
    },
    providerSource: { kind: "connected" },
    namedValues: [],
    deploymentRoles: [],
  };
}

/**
 * A graph with the given bindings and no features.
 * @param bindings - Capability and profile pairs.
 * @returns The graph.
 */
export function graphOf(
  bindings: readonly (readonly [ProviderCapability, string])[],
): ApplicationGraph {
  // A bucket, cache or job feature makes its binding a requirement the registry starts.
  const features = bindings.filter(([capability]) => FEATURES.includes(capability));
  return {
    contractVersion: GRAPH_VERSION,
    appId: "entry-fakes",
    nodes: [
      ...bindings.map(([capability, profile]) => binding(capability, profile)),
      ...features.map(
        ([kind, profile]) =>
          ({
            kind,
            id: `feature.${kind}.${profile}`,
            source,
            key: null,
            value: null,
            profile,
          }) as never,
      ),
    ],
    edges: features.map(([kind, profile]) => ({
      kind: "uses-provider-profile",
      from: `feature.${kind}.${profile}`,
      to: `provider.${kind}.${profile}`,
    })),
  };
}

/**
 * Starts the application and hands its harness value to a check.
 * @param entries - The descriptor's entries.
 * @param graph - The compiled graph.
 * @param options - The test options.
 * @param check - Reads the started application.
 * @returns The check's effect.
 */
export function withApplication<A>(
  entries: object,
  graph: ApplicationGraph,
  options: TestApplicationOptions,
  check: (value: TestApplicationHarness["Service"]["value"]) => A,
) {
  const platform = Layer.succeed(
    TestApplicationPlatform,
    TestApplicationPlatform.of({
      artifacts: async () => ({
        graph: graph as never,
        publicFingerprint: "sha256:entry-fakes",
        registry: undefined as never,
        runtimeIntegrationModules: [],
      }),
      routes: async () => [],
      providers: activateTestProviders,
      services: async () => ({ context: {}, close: async () => undefined }),
    }),
  );
  const app = { env: defineEnv({}), entries };
  return Effect.gen(function* () {
    const harness = yield* TestApplicationHarness;
    return check(harness.value);
  }).pipe(Effect.provide(testApplicationLayer(app, options).pipe(Layer.provide(platform))));
}
