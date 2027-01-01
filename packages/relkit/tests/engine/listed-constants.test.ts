/** Constants in the list form: each listed descriptor gives its own values, whatever keys they share. */
import { createApplicationContextResolver, defineConstants } from "../../src/app/index.js";
import { bindDescriptorIdentity } from "../../src/invocation/index.js";
import { s } from "../../src/schema/index.js";
import { expect, test } from "vitest";
import { invokeFunction, type InvocationTarget } from "../../src/engine/index.js";

const noop = (): void => undefined;
const log = { trace: noop, debug: noop, info: noop, warn: noop, error: noop };
const shop = defineConstants({ maxItems: 5, title: "shop" });
const depot = defineConstants({ maxItems: async () => 50 });
bindDescriptorIdentity(shop, "stock.shop");
bindDescriptorIdentity(depot, "stock.depot");

/** A function that returns the constants its list names. */
const read: InvocationTarget = {
  id: "stock.read",
  input: s.object({}),
  output: s.unknown(),
  dependencies: { constants: ["stock.shop", "stock.depot"] } as never,
  handler: (_input, context) => {
    const { stock } = (context as never as { constants: { stock: Record<string, object> } })
      .constants;
    return { shop: stock.shop, depot: stock.depot };
  },
};

/** Runs `read` over the constants an application context carries. */
const readWith = (constants: Readonly<Record<string, unknown>>) =>
  invokeFunction(read, {}, { hooks: { context: (() => ({ constants })) as never } });

test("two descriptors with the same key each give their own value", async () => {
  const resolver = createApplicationContextResolver({
    constants: { "stock.shop": shop, "stock.depot": depot },
    env: {},
  });
  const { constants } = await resolver.resolve({ signal: new AbortController().signal, log });
  expect(await readWith(constants)).toEqual({
    shop: { maxItems: 5, title: "shop" },
    depot: { maxItems: 50 },
  });
});

test("a test passes constants by key, or by service and name when a key is shared", async () => {
  expect(await readWith({ maxItems: 1, title: "flat" })).toEqual({
    shop: { maxItems: 1, title: "flat" },
    depot: { maxItems: 1 },
  });
  expect(
    await readWith({ stock: { shop: { maxItems: 1, title: "x" }, depot: { maxItems: 2 } } }),
  ).toEqual({ shop: { maxItems: 1, title: "x" }, depot: { maxItems: 2 } });
});
