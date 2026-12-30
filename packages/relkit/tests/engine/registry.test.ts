import {
  GENERATOR_VERSION,
  GRAPH_VERSION,
  MANIFEST_VERSION,
  RUNTIME_INTEGRATION_PLAN_FILE,
  RUNTIME_INTEGRATION_PLAN_VERSION,
} from "../../src/contracts/index.js";
import { hashGraph, type ApplicationGraph } from "../../src/graph/index.js";
import { describe, expect, test } from "vitest";
import {
  createFunctionRegistry,
  type FunctionHandler,
  type RuntimeManifestInput,
} from "../../src/engine/registry.js";

const source = { file: "src/functions.ts", line: 1, column: 1 } as const;
const create = (() => ({ ok: true })) as FunctionHandler;
const get = (() => ({ value: 1 })) as FunctionHandler;

function graph(): ApplicationGraph {
  return {
    contractVersion: GRAPH_VERSION,
    nodes: [
      {
        kind: "function",
        invocationMode: "callable",
        id: "orders.get",
        source,
        input: null,
        output: null,
      },
      {
        kind: "function",
        invocationMode: "callable",
        id: "orders.create",
        source,
        input: null,
        output: null,
      },
    ],
    edges: [],
  };
}

function manifest(currentGraph = graph()): RuntimeManifestInput {
  const graphHash = hashGraph(currentGraph);
  return {
    contractVersion: MANIFEST_VERSION,
    generatorVersion: GENERATOR_VERSION,
    graphHash,
    activationFingerprint: {
      graphHash,
      manifestHash: "sha256:manifest",
      runtimeIntegrationsPlanHash: "sha256:runtime-integrations",
    },
    runtimeIntegrationsPlan: {
      version: RUNTIME_INTEGRATION_PLAN_VERSION,
      fileName: RUNTIME_INTEGRATION_PLAN_FILE,
      graphHash,
    },
    functions: { "orders.get": get, "orders.create": create },
  };
}

describe("function registry", () => {
  test("verifies the pair and exposes sorted immutable lookup", () => {
    const registry = createFunctionRegistry(graph(), manifest());

    expect([...registry.keys()]).toEqual(["orders.create", "orders.get"]);
    expect(registry.get("orders.create")).toBe(create);
    expect(registry.handlers).toEqual({ "orders.create": create, "orders.get": get });
    expect(Object.isFrozen(registry)).toBe(true);
    expect(Object.isFrozen(registry.handlers)).toBe(true);
    expect(() => ((registry as { handlers: unknown }).handlers = {})).toThrow();
  });

  test("takes the hash of a plan built from the graph instead of hashing it again", () => {
    const checked = manifest();
    // A source the validator would reject: only the plan's hash can admit it.
    const unvalidated = {
      ...graph(),
      nodes: graph().nodes.map((node) => ({ ...node, source: { file: "/abs.ts", line: 0 } })),
    } as unknown as ApplicationGraph;
    expect(() => createFunctionRegistry(unvalidated, checked)).toThrow();
    const registry = createFunctionRegistry({
      graph: unvalidated,
      manifest: checked,
      plan: { graphHash: checked.graphHash },
    });
    expect([...registry.keys()]).toEqual(["orders.create", "orders.get"]);
    expect(() =>
      createFunctionRegistry({
        graph: graph(),
        manifest: checked,
        plan: { graphHash: "sha256:other" },
      }),
    ).toThrow(/does not match graph hash/u);
  });

  test("rejects stale versions and graph-hash mismatches before registration", () => {
    const staleGraph = {
      ...graph(),
      contractVersion: GRAPH_VERSION - 1,
    } as unknown as ApplicationGraph;
    expect(() => createFunctionRegistry(staleGraph, manifest(staleGraph))).toThrow(
      expect.objectContaining({ message: expect.stringContaining("Rebuild with `relkit build`") }),
    );
    expect(() =>
      createFunctionRegistry(graph(), {
        ...manifest(),
        contractVersion: MANIFEST_VERSION - 1,
      } as unknown as RuntimeManifestInput),
    ).toThrow(
      expect.objectContaining({
        code: "RELKIT_MANIFEST_VERSION_UNSUPPORTED",
      }),
    );
    const unboundGraph = {
      ...graph(),
      nodes: [
        { ...graph().nodes[0]!, errors: [{ id: "unbound.orders-not-found" }] },
        graph().nodes[1]!,
      ],
    } as ApplicationGraph;
    expect(() => createFunctionRegistry(unboundGraph, manifest())).toThrow(
      expect.objectContaining({ code: "RELKIT_GRAPH_INVALID" }),
    );
    expect(() =>
      createFunctionRegistry(graph(), { ...manifest(), graphHash: "sha256:wrong" }),
    ).toThrow(
      expect.objectContaining({
        issues: expect.arrayContaining([
          expect.objectContaining({ code: "RELKIT_GRAPH_MANIFEST_MISMATCH" }),
        ]),
      }),
    );
    expect(() =>
      createFunctionRegistry(graph(), {
        ...manifest(),
        generatorVersion: 99,
      } as unknown as RuntimeManifestInput),
    ).toThrow(expect.objectContaining({ code: "RELKIT_MANIFEST_GENERATOR_UNSUPPORTED" }));
    expect(() =>
      createFunctionRegistry(graph(), {
        ...manifest(),
        runtimeIntegrationsPlan: { ...manifest().runtimeIntegrationsPlan, graphHash: "sha256:old" },
      }),
    ).toThrow(
      expect.objectContaining({ code: "RELKIT_RUNTIME_INTEGRATION_PLAN_REFERENCE_INVALID" }),
    );
    expect(() =>
      createFunctionRegistry(graph(), {
        ...manifest(),
        activationFingerprint: { ...manifest().activationFingerprint, graphHash: "sha256:old" },
      }),
    ).toThrow(expect.objectContaining({ code: "RELKIT_RUNTIME_ACTIVATION_FINGERPRINT_INVALID" }));
  });

  test("rejects missing, extra, duplicate, and invalid handlers", () => {
    expect(() =>
      createFunctionRegistry(graph(), { ...manifest(), functions: { "orders.get": get } }),
    ).toThrow(expect.objectContaining({ code: "RELKIT_MANIFEST_HANDLER_MISSING" }));
    expect(() =>
      createFunctionRegistry(graph(), {
        ...manifest(),
        functions: { "orders.create": create, "orders.get": get, "orders.other": get },
      }),
    ).toThrow(expect.objectContaining({ code: "RELKIT_MANIFEST_HANDLER_EXTRA" }));
    expect(() =>
      createFunctionRegistry(graph(), {
        ...manifest(),
        functions: [
          ["orders.create", create],
          ["orders.create", create],
          ["orders.get", get],
        ],
      }),
    ).toThrow(expect.objectContaining({ code: "RELKIT_MANIFEST_HANDLER_DUPLICATE" }));
    expect(() =>
      createFunctionRegistry(graph(), {
        ...manifest(),
        functions: { "orders.create": "not-a-handler" } as never,
      }),
    ).toThrow(expect.objectContaining({ code: "RELKIT_MANIFEST_HANDLER_INVALID" }));
  });
});
