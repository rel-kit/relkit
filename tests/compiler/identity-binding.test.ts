import { expect, test } from "bun:test";
import {
  generateManifest,
  type NormalizedDescriptor,
} from "../../packages/cli/src/compiler/index.ts";

const schema = { $relkit: "schema", jsonSchema: { type: "object" } };

test("manifest binds exported service facades and nested errors to canonical IDs", () => {
  const error = {
    kind: "error",
    id: "orders.InvalidError",
    ref: { kind: "error", id: "orders.InvalidError" },
    data: schema,
  };
  const member = {
    kind: "function",
    id: "orders.get-order",
    ref: { kind: "function", id: "orders.get-order" },
    input: schema,
    output: schema,
    errors: [error],
  };
  const service: NormalizedDescriptor = {
    kind: "service",
    id: "orders",
    source: { file: "src/orders/service.ts", line: 1, column: 1 },
    exportName: "Orders",
    exportKind: "named",
    reference: {
      generationId: "test",
      descriptorId: "orders",
      kind: "service",
      module: "src/orders/service.ts",
      exportName: "Orders",
    },
    value: {
      kind: "service",
      id: "orders",
      ref: { kind: "service", id: "orders" },
      functions: { getOrder: member },
      getOrder: member,
    },
  };
  const tool: NormalizedDescriptor = {
    kind: "tool",
    id: "orders.get-order.tool",
    source: { file: "src/tools/orders.tool.ts", line: 1, column: 1 },
    exportName: "OrderTool",
    exportKind: "named",
    reference: {
      generationId: "test",
      descriptorId: "orders.get-order.tool",
      kind: "tool",
      module: "src/tools/orders.tool.ts",
      exportName: "OrderTool",
    },
    value: {
      kind: "tool",
      id: "orders.get-order.tool",
      ref: { kind: "tool", id: "orders.get-order.tool" },
      target: { ref: { kind: "function", id: "orders.get-order" }, input: schema, output: schema },
    },
  };

  const manifest = generateManifest({
    graphHash: "sha256:test",
    descriptors: [service, tool],
    projectRoot: "/workspace/app",
  });

  expect(manifest.activatable).toBe(true);
  expect(manifest.source).toContain(
    '__relkit_bindDescriptorIdentity(__relkit_module_0["Orders"], "orders");',
  );
  expect(manifest.source).toContain(
    '__relkit_bindDescriptorIdentity(__relkit_module_0["Orders"]["functions"]["getOrder"], "orders.get-order");',
  );
  expect(manifest.source).toContain(
    '__relkit_bindDescriptorIdentity(__relkit_module_0["Orders"]["functions"]["getOrder"]["errors"][0], "orders.InvalidError");',
  );
  expect(manifest.source).toContain(
    '__relkit_bindDescriptorIdentity(__relkit_module_1["OrderTool"]["target"], "orders.get-order");',
  );
  expect(manifest.source).toContain('services: { "orders": __relkit_module_0["Orders"] }');
});

test("a target, task, error list or store that a name gave is not bound through", () => {
  const ref = (kind: string, id: string) => ({ kind, id, ref: { kind, id } });
  const descriptor = (kind: string, id: string, exportName: string, value: object) =>
    ({
      kind,
      id,
      source: { file: `src/${exportName}.ts`, line: 1, column: 1 },
      exportName,
      exportKind: "named",
      reference: {
        generationId: "test",
        descriptorId: id,
        kind,
        module: `src/${exportName}.ts`,
        exportName,
      },
      value: { ...ref(kind, id), ...value },
    }) as NormalizedDescriptor;
  // The compiler resolved each name to the value an import gives; at runtime these are getters or
  // still names, which resolve only once the named descriptor is bound in its own module.
  const descriptors = [
    descriptor("tool", "orders.lookup-order", "lookupOrder", {
      targetName: "orders.getOrder",
      target: { ref: { kind: "function", id: "orders.getOrder" } },
    }),
    descriptor("job", "orders.cleanup", "cleanup", {
      taskName: "orders.cleanup",
      task: ref("task", "orders.cleanup"),
      errors: [ref("error", "orders.notFound")],
    }),
    descriptor("function", "orders.getOrder", "getOrder", {
      declaredErrors: ["orders.notFound"],
      errors: [ref("error", "orders.notFound")],
    }),
    descriptor("route", "route.post.orders", "POST", {
      rateLimit: { storeName: "orders.rateLimits", store: ref("cache", "orders.rateLimits") },
    }),
  ];

  const manifest = generateManifest({
    graphHash: "sha256:test",
    descriptors,
    projectRoot: "/workspace/app",
  });

  const nested = manifest.source
    .split("\n")
    .filter((line) => line.startsWith("__relkit_bindDescriptorIdentity(") && line.includes("]["));
  expect(nested).toEqual([]);
  expect(manifest.source).toContain(
    '__relkit_bindDescriptorIdentity(__relkit_module_1["cleanup"], "orders.cleanup");',
  );
});
