import { GRAPH_VERSION } from "../../src/contracts/index.js";
import type { ApplicationGraph, GraphNode, ProviderBindingNode } from "../../src/graph/index.js";
import {
  ProviderBindingResolutionError,
  type RuntimeProviderContext,
  type RuntimeProviderGeneration,
  type RuntimeProviderRegistration,
} from "../../src/provider/index.js";
import { expect, test } from "vitest";
import { createProviderRegistry } from "../../src/engine/provider-registry.js";

const source = { file: "src/app.ts", line: 1, column: 1 } as const;

test("constructs each required graph binding once and ignores unused configuration", async () => {
  const cache = provider("cache", "default", true);
  const unused = provider("bucket", "unused", true);
  const contexts: RuntimeProviderContext[] = [];
  let unusedCreates = 0;
  const registry = await createProviderRegistry({
    generationId: "generation.required",
    graph: graph([cache, unused], [cache, cache]),
    runtimeIntegrationModules: modules([
      registration("cache", "redis", (context) => {
        contexts.push(context);
        return { value: { cache: true } };
      }),
      registration("bucket", "s3", () => {
        unusedCreates += 1;
        return { value: {} };
      }),
    ]),
    bindingValues: { CACHE_URL: "redis://configured" },
  });

  expect(contexts).toHaveLength(1);
  expect(contexts[0]).toMatchObject({
    bindingId: cache.id,
    capability: "cache",
    profile: "default",
    connection: { url: "redis://configured" },
  });
  expect(unusedCreates).toBe(0);
  expect(registry.requirements.map(({ bindingId }) => bindingId)).toEqual([cache.id]);
  expect(registry.resolve("cache", "default").binding).toBe(cache);
  await registry.release();
});

test("keeps cache, bucket, job, event, and model profiles independent", async () => {
  const required = [
    provider("cache", "requests"),
    provider("bucket", "assets"),
    provider("job", "worker"),
    provider("event", "bus"),
    provider("model", "primary"),
    provider("model", "secondary"),
  ];
  const unused = provider("event", "unused", true);
  const constructed: string[] = [];
  const models: string[] = [];
  const registrations = ["cache", "job", "event", "model"].map((capability) =>
    registration(capability, "redis", (context) => {
      constructed.push(`${context.capability}.${context.profile}`);
      return {
        value:
          context.capability === "model"
            ? {
                resolveModel: (selector?: string) => {
                  models.push(`${context.profile}:${selector}`);
                  return { id: selector ?? context.profile, model: {} };
                },
              }
            : context.capability === "job"
              ? jobsAdapter()
              : { profile: context.profile },
      };
    }),
  );
  registrations.push(
    registration("bucket", "s3", (context) => {
      constructed.push(`${context.capability}.${context.profile}`);
      return { value: { profile: context.profile } };
    }),
  );

  const registry = await createProviderRegistry({
    generationId: "generation.profiles",
    graph: graph([...required, unused], required),
    runtimeIntegrationModules: modules(registrations),
  });

  expect(constructed.sort()).toEqual([
    "bucket.assets",
    "cache.requests",
    "event.bus",
    "job.worker",
    "model.primary",
    "model.secondary",
  ]);
  expect(models.sort()).toEqual(["primary:primary:test", "secondary:secondary:test"]);
  for (const binding of required) {
    expect(registry.resolve(binding.capability, binding.profile).binding).toBe(binding);
  }
  expect(registry.get("event", "unused")).toBeUndefined();
  await registry.release();
});

test("does not require model providers for graphs or inline native models", async () => {
  const registry = await createProviderRegistry({
    generationId: "generation.graph",
    graph: {
      contractVersion: GRAPH_VERSION,
      appId: "graph-test",
      nodes: [
        {
          kind: "agent",
          id: "orders.review",
          source,
          input: null,
          output: null,
          instructions: null,
          toolIds: [],
          limits: {},
          generatedFunction: {
            generated: true,
            generatedBy: "agent",
            agentId: "orders.review",
            functionId: "relkit.agent.orders.review.invoke",
          },
          profile: "default",
          execution: "graph",
        },
        {
          kind: "agent",
          id: "orders.assistant",
          source,
          input: null,
          output: null,
          instructions: null,
          toolIds: [],
          limits: {},
          generatedFunction: {
            generated: true,
            generatedBy: "agent",
            agentId: "orders.assistant",
            functionId: "relkit.agent.orders.assistant.invoke",
          },
          profile: "default",
          modelSource: "native",
        },
      ],
      edges: [],
    },
    runtimeIntegrationModules: [],
  });

  expect(registry.requirements).toEqual([]);
  await registry.release();
});

test("rejects a provider edge whose profile differs from its consumer", async () => {
  const binding = provider("cache", "requests");
  const valid = graph([binding], [binding]);
  const invalid: ApplicationGraph = {
    ...valid,
    nodes: valid.nodes.map((node, index) =>
      index === 1 ? ({ ...node, profile: "timeline" } as GraphNode) : node,
    ),
  };

  await expect(
    createProviderRegistry({
      generationId: "generation.profile-mismatch",
      graph: invalid,
      runtimeIntegrationModules: modules([]),
    }),
  ).rejects.toMatchObject({ code: "RELKIT_PROVIDER_METADATA_INVALID" });
});

test("rejects duplicate required capability profiles", async () => {
  const first = provider("cache", "requests");
  const second = { ...provider("cache", "requests"), id: "provider.cache.requests.duplicate" };

  await expect(
    createProviderRegistry({
      generationId: "generation.duplicate-profile",
      graph: graph([first, second], [first, second]),
      runtimeIntegrationModules: modules([]),
    }),
  ).rejects.toMatchObject({ code: "RELKIT_PROVIDER_METADATA_INVALID" });
});

test("isolates binding values and lifecycle across concurrent applications", async () => {
  const binding = provider("cache", "shared", true);
  const started: string[] = [];
  const released: string[] = [];
  const gate = Promise.withResolvers<void>();
  const runtimeIntegrationModules = modules([
    registration("cache", "redis", async (context) => {
      started.push(context.generationId);
      if (started.length === 2) gate.resolve();
      await gate.promise;
      return {
        value: context.connection.url,
        release: () => {
          released.push(context.generationId);
        },
      };
    }),
  ]);
  const applicationGraph = graph([binding], [binding]);
  const [first, second] = await Promise.all([
    createProviderRegistry({
      generationId: "generation.concurrent.first",
      graph: applicationGraph,
      runtimeIntegrationModules,
      bindingValues: { CACHE_URL: "redis://first" },
    }),
    createProviderRegistry({
      generationId: "generation.concurrent.second",
      graph: applicationGraph,
      runtimeIntegrationModules,
      bindingValues: { CACHE_URL: "redis://second" },
    }),
  ]);

  expect(first.resolve("cache", "shared").value).toBe("redis://first");
  expect(second.resolve("cache", "shared").value).toBe("redis://second");
  await Promise.all([first.release(), second.release()]);
  expect(released.sort()).toEqual(["generation.concurrent.first", "generation.concurrent.second"]);
});

test("runs readiness once and releases constructed bindings in reverse order", async () => {
  const first = provider("cache", "first");
  const second = provider("cache", "second");
  const lifecycle: string[] = [];
  const registry = await createProviderRegistry({
    generationId: "generation.lifecycle",
    graph: graph([second, first], [second, first]),
    runtimeIntegrationModules: modules([
      registration("cache", "redis", ({ bindingId }) => ({
        value: {},
        ready: () => {
          lifecycle.push(`ready:${bindingId}`);
        },
        release: () => {
          lifecycle.push(`release:${bindingId}`);
        },
      })),
    ]),
  });

  await registry.release();
  await registry.release();
  expect(lifecycle).toEqual([
    `ready:${first.id}`,
    `ready:${second.id}`,
    `release:${second.id}`,
    `release:${first.id}`,
  ]);
});

test("replaces only the explicitly named capability and profile", async () => {
  const replaced = provider("cache", "replaced");
  const configured = provider("cache", "configured");
  const created: string[] = [];
  const registry = await createProviderRegistry({
    generationId: "generation.replacements",
    graph: graph([replaced, configured], [replaced, configured]),
    runtimeIntegrationModules: modules([
      registration("cache", "redis", ({ bindingId }) => {
        created.push(bindingId);
        return { value: { real: bindingId } };
      }),
    ]),
    replacements: {
      cache: { replaced: { value: { fake: true } } },
    },
  });

  expect(registry.resolve("cache", "replaced").value).toEqual({ fake: true });
  expect(registry.resolve("cache", "configured").value).toEqual({ real: configured.id });
  expect(created).toEqual([configured.id]);
  await registry.release();
});

test("cleans up a readiness failure without exposing its cause", async () => {
  const first = provider("cache", "first");
  const second = provider("cache", "second");
  const released: string[] = [];
  let failure: unknown;
  try {
    await createProviderRegistry({
      generationId: "generation.failure",
      graph: graph([first, second], [first, second]),
      runtimeIntegrationModules: modules([
        registration("cache", "redis", ({ bindingId }) => ({
          value: {},
          ready: () => {
            if (bindingId === second.id) throw new Error("synthetic-secret-readiness");
          },
          release: () => {
            released.push(bindingId);
          },
        })),
      ]),
    });
  } catch (error) {
    failure = error;
  }

  expect(failure).toMatchObject({ code: "RELKIT_PROVIDER_READINESS_FAILED" });
  expect(String(failure)).not.toContain("synthetic-secret-readiness");
  expect(JSON.stringify(failure)).not.toContain("synthetic-secret-readiness");
  // The kind of the error is what an operator may read about it.
  expect(failure).toMatchObject({
    failure: { causes: [{ message: "An error of the kind Error was thrown." }] },
  });
  expect(released).toEqual([second.id, first.id]);
});

test("names the variable of a connection value the provider cannot use, and not the value", async () => {
  const binding = provider("cache", "malformed", true);

  const failure: unknown = await createProviderRegistry({
    generationId: "generation.malformed",
    graph: graph([binding], [binding]),
    runtimeIntegrationModules: modules([
      registration("cache", "redis", ({ bindingId }) => {
        throw new ProviderBindingResolutionError(
          "INVALID_CONNECTION_VALUE",
          bindingId,
          "url",
          "is not a Redis address",
        );
      }),
    ]),
    bindingValues: { CACHE_URL: "synthetic-secret-url" },
  }).catch((error: unknown) => error);

  expect(failure).toMatchObject({ code: "RELKIT_PROVIDER_CONFIGURATION_INVALID" });
  expect(String(failure)).toContain("CACHE_URL is not usable: ");
  expect(String(failure)).toContain('connection field "url" is not a Redis address');
  expect(String(failure)).not.toContain("synthetic-secret-url");
});

test("keeps what else a provider throws while it is created to itself", async () => {
  const binding = provider("cache", "throwing", true);

  const failure: unknown = await createProviderRegistry({
    generationId: "generation.throwing",
    graph: graph([binding], [binding]),
    runtimeIntegrationModules: modules([
      registration("cache", "redis", ({ connection }) => {
        throw new TypeError(`Bad address ${String(connection.url)}`);
      }),
    ]),
    bindingValues: { CACHE_URL: "synthetic-secret-url" },
  }).catch((error: unknown) => error);

  expect(failure).toMatchObject({ code: "RELKIT_PROVIDER_CONSTRUCTION_FAILED" });
  expect(String(failure)).not.toContain("synthetic-secret-url");
});

test("reports release failure without exposing integration details", async () => {
  const binding = provider("cache", "release");
  const registry = await createProviderRegistry({
    generationId: "generation.release-failure",
    graph: graph([binding], [binding]),
    runtimeIntegrationModules: modules([
      registration("cache", "redis", () => ({
        value: {},
        release: () => {
          throw new Error("synthetic-secret-release");
        },
      })),
    ]),
  });

  let failure: unknown;
  try {
    await registry.release();
  } catch (error) {
    failure = error;
  }
  expect(failure).toMatchObject({ code: "RELKIT_PROVIDER_RELEASE_FAILED" });
  expect(String(failure)).not.toContain("synthetic-secret-release");
});

test("requires the native jobs marker for task-backed jobs", async () => {
  const binding = provider("job", "task-runtime");
  const taskJob = {
    kind: "job" as const,
    id: "job.task-runtime",
    source,
    executionModel: "task" as const,
    name: "taskRuntime",
    jobId: "task-runtime",
    taskId: "task-runtime",
    taskVersion: "1",
    profile: "task-runtime",
    implicit: true,
    default: true,
    input: null,
  };
  const applicationGraph: ApplicationGraph = {
    contractVersion: GRAPH_VERSION,
    appId: "registry-task-test",
    nodes: [binding, taskJob],
    edges: [{ kind: "uses-provider-profile", from: taskJob.id, to: binding.id }],
  };
  await expect(
    createProviderRegistry({
      generationId: "generation.task-invalid",
      graph: applicationGraph,
      runtimeIntegrationModules: modules([
        registration("job", "redis", () => ({ value: { createQueue: () => undefined } })),
      ]),
    }),
  ).rejects.toMatchObject({ code: "RELKIT_PROVIDER_RUNTIME_INVALID" });
});

/** A minimal native jobs adapter accepted for task-backed job bindings. */
function jobsAdapter() {
  return {
    kind: "jobs-adapter-runtime",
    protocolVersion: 1,
    capabilities: { service: "native", features: {} },
    submit: async () => ({}),
    get: async () => ({}),
    list: async () => ({}),
    observe: () => (async function* () {})(),
    cancel: async () => ({}),
    close: async () => undefined,
  };
}

function graph(
  providers: readonly ProviderBindingNode[],
  required: readonly ProviderBindingNode[],
): ApplicationGraph {
  const consumers = required.map(logicalNode);
  return {
    contractVersion: GRAPH_VERSION,
    appId: "registry-test",
    nodes: [...providers, ...consumers],
    edges: consumers.map((consumer, index) => ({
      kind: "uses-provider-profile" as const,
      from: consumer.id,
      to: required[index]!.id,
    })),
  };
}

function logicalNode(binding: ProviderBindingNode, index: number): GraphNode {
  const base = { id: `${binding.capability}.${index}`, source, profile: binding.profile };
  switch (binding.capability) {
    case "bucket":
      return { ...base, kind: "bucket", visibility: "private" };
    case "cache":
      return { ...base, kind: "cache", key: null, value: null };
    case "job":
      return {
        ...base,
        kind: "job",
        executionModel: "task",
        name: `job${index}`,
        jobId: base.id,
        taskId: "jobs.task",
        taskVersion: "1",
        implicit: true,
        default: true,
        input: null,
      };
    case "event":
      return { ...base, kind: "event", version: 1, input: null };
    case "model":
      return {
        ...base,
        kind: "agent",
        input: null,
        output: null,
        model: `${binding.profile}:test`,
        instructions: null,
        toolIds: [],
        limits: {},
        generatedFunction: {
          generated: true,
          generatedBy: "agent",
          agentId: base.id,
          functionId: `relkit.agent.${base.id}.invoke`,
        },
      };
    case "realtime":
    case "agent-state":
    case "email":
    case "push":
      throw new Error("Observability has no logical profile consumer in this runtime cohort");
  }
}

function provider(
  capability: ProviderBindingNode["capability"],
  profile: string,
  named = false,
): ProviderBindingNode {
  return {
    kind: "provider",
    id: `provider.${capability}.${profile}`,
    source,
    capability,
    profile,
    adapter: {
      integrationId: "test",
      adapterId: capability === "bucket" ? "s3" : "redis",
      protocolVersion: 1,
      behavior: {},
      connectionContract: named
        ? { url: { required: true, sensitive: true, authoredValue: "fallback" } }
        : {},
      connection: {},
      features: [],
    },
    providerSource: { kind: "connected" },
    namedValues: named
      ? [
          {
            field: "url",
            name: capability === "bucket" ? "BUCKET_URL" : "CACHE_URL",
            type: "secret-string",
            sensitive: true,
          },
        ]
      : [],
    deploymentRoles: [],
  };
}

function registration(
  capability: string,
  adapterId: string,
  create: (
    context: RuntimeProviderContext,
  ) => RuntimeProviderGeneration | Promise<RuntimeProviderGeneration>,
): RuntimeProviderRegistration {
  return { capability, adapterId, protocolVersion: 1, create };
}

function modules(registrations: readonly RuntimeProviderRegistration[]) {
  return [
    {
      packageName: "@relkit/test-integration",
      packageVersion: "0.1.0",
      exportName: "./runtime",
      module: {
        runtimeIntegration: {
          kind: "runtime-integration",
          integrationId: "test",
          registrations,
        },
      },
    },
  ];
}
