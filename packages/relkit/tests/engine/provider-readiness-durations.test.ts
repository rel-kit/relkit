/**
 * Verifies that the provider registry measures how long each configuration entry took from
 * construction to ready, which a development server reports to `relkit dev --timings`. A test
 * cache integration becomes ready after a fixed delay; the registry names the entry
 * `cache.default` and reports at least that delay.
 */
import { expect, test } from "vitest";
import { GRAPH_VERSION } from "../../src/contracts/index.js";
import { createProviderRegistry } from "../../src/engine/provider-registry.js";
import type { ApplicationGraph, ProviderBindingNode } from "../../src/graph/index.js";

const source = { file: "src/app.ts", line: 1, column: 1 } as const;

const READY_AFTER_MS = 150;

test("reports each provider entry's readiness duration", async () => {
  const cache = cacheBinding("default");
  const registry = await createProviderRegistry({
    generationId: "generation.readiness",
    graph: cacheGraph(cache),
    runtimeIntegrationModules: [
      {
        packageName: "@relkit/test-integration",
        packageVersion: "0.1.0",
        exportName: "./runtime",
        module: {
          runtimeIntegration: {
            kind: "runtime-integration",
            integrationId: "test",
            registrations: [
              {
                capability: "cache",
                adapterId: "redis",
                protocolVersion: 1,
                create: () => ({
                  value: { cache: true },
                  ready: () => new Promise<void>((done) => setTimeout(done, READY_AFTER_MS)),
                }),
              },
            ],
          },
        },
      },
    ],
    bindingValues: {},
  });
  try {
    expect(registry.readiness).toHaveLength(1);
    expect(registry.readiness?.[0]?.entry).toBe("cache.default");
    // Timers may fire a millisecond early; the duration covers the whole readiness wait.
    expect(registry.readiness?.[0]?.durationMs).toBeGreaterThanOrEqual(READY_AFTER_MS - 5);
  } finally {
    await registry.release();
  }
});

/**
 * Builds a graph with one cache consumer of a binding.
 * @param binding - Cache provider binding.
 * @returns The graph the registry acquires from.
 */
function cacheGraph(binding: ProviderBindingNode): ApplicationGraph {
  return {
    contractVersion: GRAPH_VERSION,
    appId: "readiness-test",
    nodes: [
      binding,
      { id: "cache.0", source, profile: binding.profile, kind: "cache", key: null, value: null },
    ],
    edges: [{ kind: "uses-provider-profile", from: "cache.0", to: binding.id }],
  };
}

/**
 * Builds a cache binding of the test integration.
 * @param profile - Entry name under `providers.cache`.
 * @returns The provider binding node.
 */
function cacheBinding(profile: string): ProviderBindingNode {
  return {
    kind: "provider",
    id: `provider.cache.${profile}`,
    source,
    capability: "cache",
    profile,
    adapter: {
      integrationId: "test",
      adapterId: "redis",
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
