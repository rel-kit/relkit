import { describe, expect, test } from "vitest";
import { GRAPH_VERSION } from "../../src/contracts/index.js";
import {
  GRAPH_EDGE_KINDS,
  GRAPH_NODE_KINDS,
  isGraphEdgeKind,
  isGraphNodeKind,
  validateGraphShape,
  type AgentNode,
  type ApplicationGraph,
  type HttpTriggerConfig,
  type TargetsFunctionEdge,
} from "../../src/graph/index.js";

const source = { file: "src/app.ts", line: 1, column: 1 } as const;

describe("graph model", () => {
  test("exposes only the approved node and declared edge kinds", () => {
    expect(GRAPH_NODE_KINDS).toEqual([
      "app",
      "env",
      "function",
      "task",
      "error",
      "trigger",
      "job",
      "event",
      "bucket",
      "cache",
      "tool",
      "agent",
      "channel",
      "provider",
      "service",
      "middleware",
      "hook",
      "email",
      "pdf",
      "notification",
    ]);
    expect(GRAPH_EDGE_KINDS).toEqual([
      "targets-function",
      "targets-task",
      "calls-function",
      "enqueues-job",
      "triggers-job",
      "triggers-task",
      "publishes-event",
      "listens-to-event",
      "triggers-channel",
      "uses-database",
      "uses-bucket",
      "uses-cache",
      "invokes-agent",
      "exposes-as-tool",
      "uses-tool",
      "uses-provider-profile",
      "exposes-function",
      "exposes-event",
      "exposes-task",
      "exposes-job",
      "depends-on-service",
      "mounts-service",
      "declares-error",
      "uses-middleware",
      "uses-hook",
      "uses-email",
      "uses-pdf",
      "uses-notification",
    ]);
    expect(isGraphNodeKind("route")).toBe(false);
    expect(isGraphNodeKind("event-trigger")).toBe(false);
    expect(isGraphEdgeKind("unknown")).toBe(false);
  });

  test("models ordered HTTP metadata and generated agent identity as data", () => {
    const config: HttpTriggerConfig = {
      method: "POST",
      path: "/orders",
      request: { kind: "input" },
      responses: [],
      middleware: [
        { id: "auth", path: "/orders/*", order: 0, match: "always" },
        { id: "audit", path: "*", order: 1, match: "always" },
      ],
      transforms: [{ id: "orders.normalize", schema: { type: "object" } }],
    };
    const generated = {
      generated: true as const,
      generatedBy: "agent" as const,
      agentId: "orders.support",
      functionId: "relkit.agent.orders.support.invoke",
    };
    const agent: AgentNode = {
      kind: "agent",
      id: "orders.support",
      source,
      input: { type: "object" },
      output: { type: "object" },
      model: "default",
      instructions: "help with orders",
      toolIds: ["orders.lookup"],
      limits: { maxSteps: 3 },
      profile: "default",
      generatedFunction: generated,
    };
    const edge: TargetsFunctionEdge = {
      kind: "targets-function",
      from: "orders.route",
      to: "orders.create",
      role: "primary",
    };
    const graph: ApplicationGraph = {
      contractVersion: GRAPH_VERSION,
      appId: "orders",
      nodes: [agent],
      edges: [edge],
    };
    expect(config.middleware.map((entry) => entry.id)).toEqual(["auth", "audit"]);
    expect(config.transforms[0]?.id).toBe("orders.normalize");
    expect(graph.nodes[0]?.kind).toBe("agent");
    expect(graph.edges[0]?.kind).toBe("targets-function");
  });

  test("validates safe provider projections and rejects legacy ownership metadata", () => {
    const provider = {
      kind: "provider" as const,
      id: "provider.cache.default",
      source,
      capability: "cache" as const,
      profile: "default",
      adapter: {
        integrationId: "redis",
        adapterId: "redis",
        protocolVersion: 1 as const,
        behavior: {},
        connectionContract: {
          url: { required: true, sensitive: true, authoredValue: "fixed" as const },
        },
        connection: {},
        features: ["atomicIncrement"],
      },
      providerSource: { kind: "connected" as const },
      namedValues: [{ field: "url", name: "CACHE_URL", type: "secret-string", sensitive: true }],
      deploymentRoles: [],
    };
    expect(() =>
      validateGraphShape({ contractVersion: GRAPH_VERSION, nodes: [provider], edges: [] }),
    ).not.toThrow();
    expect(() =>
      validateGraphShape({
        contractVersion: GRAPH_VERSION,
        nodes: [{ ...provider, ownership: "external" }],
        edges: [],
      }),
    ).toThrow("provider metadata is invalid");
    expect(() =>
      validateGraphShape({
        contractVersion: GRAPH_VERSION,
        nodes: [
          {
            ...provider,
            namedValues: [{ ...provider.namedValues[0]!, value: "must-not-cross-graph" }],
          },
        ],
        edges: [],
      }),
    ).toThrow("namedValues[0] is invalid");
  });
});
