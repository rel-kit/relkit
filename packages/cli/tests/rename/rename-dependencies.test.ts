/** `relkit rename` also renames `dependencies` list entries and the handler context paths that name the target. */
import { expect, test } from "bun:test";
import { planRename } from "../../src/rename/rename-plan.js";

const sources = new Map(
  Object.entries({
    "src/services/orders/service.ts":
      'import { defineService } from "relkit";\nexport const orders = defineService({ functions: ["orders.place"] });\n',
    "src/services/orders/cache/prices.cache.ts":
      'import { defineCache } from "relkit/cache";\nexport const prices = defineCache({ key, value });\n',
    "src/services/orders/functions/place.function.ts": `import { defineFunction } from "relkit";
export const place = defineFunction({
  dependencies: { cache: ["orders.prices"] },
  handler: async (_, context) => context.cache.orders.prices.get("a"),
});
`,
  }),
);

test("a cache rename renames its dependency list entry and handler path", () => {
  const plan = planRename(sources, { kind: "cache", from: "orders.prices", to: "orders.rates" });
  if ("code" in plan) throw new Error(plan.message);
  const place = plan.files.get("src/services/orders/functions/place.function.ts");
  expect(place).toContain('dependencies: { cache: ["orders.rates"] }');
  expect(place).toContain('context.cache.orders.rates.get("a")');
  expect(plan.lines.map(({ text }) => text)).toContain('"orders.prices" becomes "orders.rates"');
});
