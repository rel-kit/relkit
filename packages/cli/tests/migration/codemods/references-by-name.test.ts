/**
 * Rule `references-by-name` (design D10): a job's `task`, a tool's `target`, an agent's `tools`, a
 * route rate limit's `store` and `http.transform` are written as names; a tool file written with
 * `asTool({ id })` becomes `defineTool`; imports only those references used go; `errors` is left to
 * `context-fail`; outside `src` and wherever the rule cannot name a reference it stays with a
 * finding. A second run changes nothing.
 */
import { describe, expect, test } from "bun:test";
import { referencesByNameRule } from "../../../src/migration/code-rules/references-by-name.js";
import { testContext } from "./fixture.js";

const orders = "src/services/orders";
const base = {
  [`${orders}/service.ts`]: `import { defineService } from "relkit/services";
import { getOrder } from "./functions/get-order.function.js";
export const orders = defineService({ functions: { getOrder } });
`,
  [`${orders}/functions/get-order.function.ts`]:
    'import { defineFunction } from "relkit";\nexport const getOrder = defineFunction({ input, output, handler });\n',
  [`${orders}/tasks/export-orders.task.ts`]:
    'import { defineTask } from "relkit/tasks";\nexport const exportOrders = defineTask({ id: "orders.export-orders", version: "1", handler });\n',
  [`${orders}/tools/lookup-order.tool.ts`]: `import { getOrder } from "../functions/get-order.function.js";
export const lookupOrder = getOrder.asTool({ id: "orders.lookup-order", description: "Read" });
`,
  [`${orders}/cache/rate-limits.cache.ts`]:
    'import { defineCache } from "relkit/cache";\nexport const rateLimits = defineCache({ id: "orders.rate-limits", key, value });\n',
  "src/routes/transforms/orders/normalize-id.transform.ts":
    'import { defineTransform } from "relkit/routes";\nexport const normalizeId = defineTransform({ schema });\n',
};

/** Runs the rule over one file and checks that a second run changes nothing. */
function migrate(path: string, text: string) {
  const context = testContext({ sources: new Map(Object.entries({ ...base, [path]: text })) });
  expect(referencesByNameRule.appliesTo(path)).toBe(true);
  const result = referencesByNameRule.apply({ path, text }, context);
  const again = referencesByNameRule.apply({ path, text: result.text }, context);
  expect(again.text).toBe(result.text);
  return { text: result.text, messages: result.findings.map(({ message }) => message) };
}

describe("references-by-name", () => {
  test("a job's task and an agent's tools are written as names; errors stay", () => {
    const job = migrate(
      `${orders}/jobs/export-orders.job.ts`,
      `import { defineJob } from "relkit/jobs";
import { exportOrders as task } from "../tasks/export-orders.task.js";
import { declined } from "../errors/declined.error.js";
export const exportOrders = defineJob({ task, errors: [declined] });
`,
    );
    expect(job.text).toBe(`import { defineJob } from "relkit/jobs";
import { declined } from "../errors/declined.error.js";
export const exportOrders = defineJob({ task: "orders.exportOrders", errors: [declined] });
`);
    expect(job.messages).toEqual(["Wrote the name: orders.exportOrders."]);
    const agent = migrate(
      `${orders}/agents/support.agent.ts`,
      `import { defineAgent } from "relkit/agents";
import { lookupOrder } from "../tools/lookup-order.tool.js";
export const support = defineAgent({ tools: [lookupOrder, "orders.cancelOrder"] });
`,
    );
    expect(agent.text).toBe(`import { defineAgent } from "relkit/agents";
export const support = defineAgent({ tools: ["orders.lookupOrder", "orders.cancelOrder"] });
`);
  });

  test("a tool's target, by import or service member, and asTool become names", () => {
    const tool = migrate(
      "src/routes/cancel.tool.ts",
      `import { defineTool } from "relkit/tools";
import { orders } from "../services/orders/service.js";
export const cancel = defineTool({ id: "orders.cancel", target: orders.getOrder });
`,
    );
    expect(tool.text).toBe(`import { defineTool } from "relkit/tools";
export const cancel = defineTool({ id: "orders.cancel", target: "orders.getOrder" });
`);
    // Outside src a direct test may load no manifest, so the reference is listed, not rewritten.
    const fixture = `import { defineTool } from "relkit/tools";
import { orders } from "../../src/services/orders/service.js";
export const cancel = defineTool({ id: "orders.cancel", target: orders.getOrder });
`;
    const listed = migrate("tests/fixtures/cancel.ts", fixture);
    expect(listed.text).toBe(fixture);
    expect(listed.messages[0]).toContain("Write the name where the test starts the application.");
    const asTool = migrate(
      `${orders}/tools/lookup-order.tool.ts`,
      base[`${orders}/tools/lookup-order.tool.ts`]!,
    );
    expect(asTool.text).toBe(`import { defineTool } from "relkit/tools";
export const lookupOrder = defineTool({ target: "orders.getOrder", id: "orders.lookup-order", description: "Read" });
`);
    expect(asTool.messages).toEqual(["Wrote the tool with defineTool and its function's name."]);
  });

  test("a file a test imports directly keeps its references, with a finding", () => {
    const path = `${orders}/tools/lookup-order.tool.ts`;
    const text = base[path]!;
    const sources = new Map(
      Object.entries({
        ...base,
        "tests/tools.test.ts": `import { lookupOrder } from "../${path}";\n`,
      }),
    );
    const result = referencesByNameRule.apply({ path, text }, testContext({ sources }));
    expect(result.text).toBe(text);
    expect(result.findings.map(({ message }) => message)).toEqual([
      "This reference stays: a name resolves once the application's manifest is bound, which a direct test may not load. tests/tools.test.ts imports this file; write the name once it starts the application.",
    ]);
  });

  test("a rate-limit store and a transform in a route are written as names", () => {
    const { text } = migrate(
      "src/routes/orders/route.ts",
      `import { defineRoutes, http } from "relkit/routes";
import { z } from "zod";
import { normalizeId } from "@app/routes/transforms/orders/normalize-id.transform.js";
export const routes = defineRoutes({
  GET: {
    target: "orders.getOrder",
    request: http.input({ orderId: http.transform(normalizeId, http.path("orderId")) }),
    rateLimit: {
      limit: 20,
      store: { ref: { kind: "cache", id: "orders.rate-limits" }, key: z.string(), value: z.number() },
    },
  },
});
`,
    );
    expect(text).toBe(`import { defineRoutes, http } from "relkit/routes";
export const routes = defineRoutes({
  GET: {
    target: "orders.getOrder",
    request: http.input({ orderId: http.transform("orders.normalizeId", http.path("orderId")) }),
    rateLimit: {
      limit: 20,
      store: "orders.rateLimits",
    },
  },
});
`);
  });

  test("what the rule cannot name stays, and the finding says why", () => {
    const before = `import { defineAgent } from "relkit/agents";
import { getOrder } from "../functions/get-order.function.js";
import { other } from "some-package";
export const support = defineAgent({ tools: [other, getOrder.asTool()] });
export const derived = getOrder.asTool({ description: "Read" });
`;
    const { text, messages } = migrate(`${orders}/agents/support.agent.ts`, before);
    expect(text).toBe(before);
    expect(messages).toEqual([
      "This reference stays. other is not imported from a file of this project.",
      "This asTool call stays. Move it to its own tool file as defineTool({ target, … }).",
      "This asTool call stays. Its tool ID is derived from the function; write defineTool with that id by hand.",
    ]);
  });
});
