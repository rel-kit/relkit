/**
 * Rule `dependencies-by-name` (design D3, D16): dependency maps become lists, handler paths gain the
 * service, the default database, constants and prompts are declared where read, what the rule cannot
 * follow keeps its maps with a finding, and test clients move to kind, service and name.
 */
import { describe, expect, test } from "bun:test";
import { dependenciesByNameRule } from "../../../src/migration/code-rules/dependencies-by-name.js";
import { testContext } from "./fixture.js";

const orders = "src/services/orders";
const base = {
  [`${orders}/service.ts`]:
    'import { defineService } from "relkit";\nexport const orders = defineService({ functions: ["orders.place"] });\n',
  [`${orders}/cache/prices.cache.ts`]:
    'import { defineCache } from "relkit/cache";\nexport const prices = defineCache({ id: "orders.prices", key, value });\n',
  "src/services/billing/service.ts":
    'import { defineService } from "relkit";\nexport const billing = defineService({ functions: ["billing.charge"] });\n',
  "src/services/billing/functions/charge.function.ts":
    'import { defineFunction } from "relkit";\nexport const charge = defineFunction({ input, output, handler });\n',
  [`${orders}/constants/limits.constants.ts`]:
    'import { defineConstants } from "relkit";\nexport const limits = defineConstants({ maxItems: 5 });\n',
  [`${orders}/prompts/greeting.prompt.ts`]:
    'import { definePrompt } from "relkit";\nexport const greeting = definePrompt("Hello");\n',
};
const place = `${orders}/functions/place.function.ts`;

/** Runs the rule over every file and checks that a second run changes nothing. */
function migrate(files: Record<string, string>) {
  const sources = new Map(Object.entries({ ...base, ...files }));
  const context = testContext({ sources });
  const out: Record<string, string> = {};
  const messages: string[] = [];
  for (const [path, text] of sources) {
    const result = dependenciesByNameRule.apply({ path, text }, context);
    out[path] = result.text;
    messages.push(...result.findings.map(({ message }) => message));
  }
  const again = testContext({ sources: new Map(Object.entries(out)) });
  for (const [path, text] of Object.entries(out))
    expect(dependenciesByNameRule.apply({ path, text }, again).text).toBe(text);
  return { out, messages };
}

describe("dependencies-by-name", () => {
  test("maps become lists, paths gain the service, and ambient reads are declared", () => {
    const { out, messages } = migrate({
      [place]: `import { defineFunction } from "relkit";
import { prices } from "../cache/prices.cache.js";
import { charge as pay } from "../../billing/functions/charge.function.js";
export const place = defineFunction({
  input,
  output,
  dependencies: {
    cache: { prices },
    functions: { pay },
  },
  handler: async (input, context) => {
    const price = await context.cache.prices.get(input.sku);
    await context.functions.pay({ cents: price });
    await context.database.orders.insert({ max: context.constants.maxItems });
    return context.prompts.greeting;
  },
});
`,
    });
    expect(out[place]).toBe(`import { defineFunction } from "relkit";
export const place = defineFunction({
  input,
  output,
  dependencies: {
    cache: ["orders.prices"],
    functions: ["billing.charge"],
    constants: ["orders.limits"],
    prompts: ["orders.greeting"],
    databases: ["database"],
  },
  handler: async (input, context) => {
    const price = await context.cache.orders.prices.get(input.sku);
    await context.functions.billing.charge({ cents: price });
    await context.database.orders.insert({ max: context.constants.orders.limits.maxItems });
    return context.prompts.orders.greeting;
  },
});
`);
    expect(messages).toContain(
      "Named the dependencies in lists: cache orders.prices; functions billing.charge; constants orders.limits; prompts orders.greeting; databases database.",
    );
  });

  test("a destructured context is rewritten too", () => {
    const { out } = migrate({
      [place]: `import { defineFunction } from "relkit";
import { prices } from "../cache/prices.cache.js";
export const place = defineFunction({ dependencies: { cache: { prices } }, handler: async (_, { cache }) => cache.prices.get("a") });
`,
    });
    expect(out[place]).toContain('dependencies: { cache: ["orders.prices"] }');
    expect(out[place]).toContain('cache.orders.prices.get("a")');
  });

  test("a job whose stored ID has no service keeps its map entry and is listed", () => {
    const job = `${orders}/jobs/cleanup.job.ts`;
    const { out, messages } = migrate({
      [job]:
        'import { defineJob } from "relkit/jobs";\nexport const cleanup = defineJob({ name: "cleanupOrders", task, service });\n',
      [place]: `import { defineFunction } from "relkit";
import { cleanup } from "../jobs/cleanup.job.js";
export const place = defineFunction({ dependencies: { jobs: { cleanup } }, handler: async (_, context) => context.jobs.cleanup.trigger({}) });
`,
    });
    expect(out[place]).toContain("dependencies: { jobs: { cleanup } }");
    expect(out[place]).not.toContain("orders.cleanup");
    expect(messages).toContain(
      `The dependency maps stay. ${orders}/jobs/cleanup.job.ts defines a job whose stored ID has no service, so it has no name.`,
    );
  });

  test("a job named by a dotted stored ID is listed by that name", () => {
    const job = `${orders}/jobs/cleanup.job.ts`;
    const { out } = migrate({
      [job]:
        'import { defineJob } from "relkit/jobs";\nexport const cleanup = defineJob({ id: "orders.cleanup-orders", name: "cleanupOrders", task, service });\n',
      [place]: `import { defineFunction } from "relkit";
import { cleanup } from "../jobs/cleanup.job.js";
export const place = defineFunction({ dependencies: { jobs: { cleanup } }, handler: async (_, context) => context.jobs.cleanup.trigger({}) });
`,
    });
    expect(out[place]).toContain('jobs: ["orders.cleanupOrders"]');
  });

  test("what it cannot follow keeps the maps and is listed", () => {
    const { out, messages } = migrate({
      [place]: `import { defineFunction } from "relkit";
import { prices } from "../cache/prices.cache.js";
export const place = defineFunction({ dependencies: { cache: { prices } }, handler: async (_, context) => helper(context) });
`,
    });
    expect(out[place]).toContain("dependencies: { cache: { prices } }");
    expect(messages).toContain(
      "The dependency maps stay. The handler passes its whole context on.",
    );
  });

  test("an invokeFunction call passes its clients by kind, service and name", () => {
    const test = "tests/place.test.ts";
    const { out } = migrate({
      [place]: `import { defineFunction } from "relkit";
import { prices } from "../cache/prices.cache.js";
export const place = defineFunction({ dependencies: { cache: { prices } }, handler: async (_, context) => context.cache.prices.get("a") });
`,
      [test]: `import { invokeFunction } from "@relkit/testing";
import { place } from "../src/services/orders/functions/place.function.js";
await invokeFunction(place, {}, { clients: { cache: { prices: fake } } });
`,
    });
    expect(out[test]).toContain("{ clients: { cache: { orders: { prices: fake } } } }");
  });

  test("commerce's cache test: clients in a local const move once", () => {
    const test = "tests/cache.test.ts";
    const { out } = migrate({
      [place]: `import { defineFunction } from "relkit";
import { prices } from "../cache/prices.cache.js";
export const place = defineFunction({ dependencies: { cache: { prices } }, handler: async (_, context) => context.cache.prices.get("a") });
`,
      [test]: `import { createTestCacheFake, invokeFunction } from "@relkit/testing";
import { place } from "../src/services/orders/functions/place.function.js";
const cache = createTestCacheFake();
const clients = { cache: { prices: cache.provider } };
await invokeFunction(place, "a", { clients });
await invokeFunction(place, "b", { clients });
`,
    });
    expect(out[test]).toContain(
      "const clients = { cache: { orders: { prices: cache.provider } } };",
    );
  });

  test("a call whose target keeps its maps keeps its clients and is listed", () => {
    const test = "tests/place.test.ts";
    const { out, messages } = migrate({
      [place]: `import { defineFunction } from "relkit";
import { prices } from "../cache/prices.cache.js";
export const place = defineFunction({ dependencies: { cache: { prices } }, handler: async (_, context) => helper(context) });
`,
      [test]: `import { invokeFunction } from "@relkit/testing";
import { place } from "../src/services/orders/functions/place.function.js";
await invokeFunction(place, {}, { clients: { cache: { prices: fake } } });
`,
    });
    expect(out[test]).toContain("{ clients: { cache: { prices: fake } } }");
    expect(messages).toContain("The clients stay by local key: place keeps its dependency maps.");
  });
  test("hooks move with the handler, and an empty map becomes an empty list", () => {
    const { out } = migrate({
      [place]: `import { defineFunction } from "relkit";
import { prices } from "../cache/prices.cache.js";
export const place = defineFunction({
  input,
  output,
  dependencies: { cache: { prices }, functions: {} },
  onBefore: async (input, context) => {
    await context.database.orders.count();
    return input;
  },
  handler: async (input, context) => context.cache.prices.get(input.sku),
});
`,
    });
    expect(out[place]).toContain(
      'dependencies: { cache: ["orders.prices"], functions: [], databases: ["database"] }',
    );
    expect(out[place]).toContain("context.cache.orders.prices.get(input.sku)");
    expect(out[place]).not.toContain("import { prices }");
  });

  test("a hook that passes its context on keeps the maps", () => {
    const { out, messages } = migrate({
      [place]: `import { defineFunction } from "relkit";
import { prices } from "../cache/prices.cache.js";
export const place = defineFunction({
  input,
  output,
  dependencies: { cache: { prices } },
  onAfter: (output, context) => audit(context),
  handler: async (input, context) => context.cache.prices.get(input.sku),
});
`,
    });
    expect(out[place]).toContain("cache: { prices }");
    expect(messages.some((message) => message.startsWith("The dependency maps stay."))).toBe(true);
  });
  test("a hook written elsewhere keeps the maps", () => {
    const { out, messages } = migrate({
      [place]: `import { defineFunction } from "relkit";
import { prices } from "../cache/prices.cache.js";
export const place = defineFunction({
  input,
  output,
  dependencies: { cache: { prices } },
  onBefore,
  handler: async (input, context) => context.cache.prices.get(input.sku),
});
`,
    });
    expect(out[place]).toContain("cache: { prices }");
    expect(messages).toContain(
      "The dependency maps stay. The onBefore hook is not written inline, so its reads cannot be followed.",
    );
  });
});
