import { expect, test } from "vitest";
import { s } from "../../src/schema/index.js";
import { defineFunction } from "../../src/functions/define-function.js";
import { createFunctionGraphNode } from "../../src/functions/function-graph-node.js";
import { createFunctionToolInvoker } from "../../src/functions/function-tool-runtime.js";

test("direct Promise invoker and graph node adapters use the default runtime", async () => {
  const target = defineFunction({
    id: "orders.lookup",
    input: s.object({ id: s.string() }),
    output: s.object({ id: s.string() }),
    handler: ({ id }) => ({ id: `handler:${id}` }),
  });
  const invoke = createFunctionToolInvoker(target, {
    id: "orders.lookup-tool",
    sideEffect: "read",
    approval: "never",
  });
  const node = createFunctionGraphNode(target, target);

  await expect(invoke({ id: "one" })).resolves.toEqual({ id: "handler:one" });
  await expect(node.invoke({ id: "two" })).resolves.toEqual({ id: "handler:two" });
});
