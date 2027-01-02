/**
 * Constants and prompts in the list form: each listed descriptor gives its own values, whatever keys
 * they share, and a running invocation keeps its values when a reload binds a newer descriptor.
 */
import {
  createApplicationContextResolver,
  defineConstants,
  definePrompt,
} from "../../src/app/index.js";
import { bindDescriptorIdentity } from "../../src/invocation/index.js";
import { s } from "../../src/schema/index.js";
import { expect, test } from "vitest";
import { invokeFunction, type InvocationTarget } from "../../src/engine/index.js";
import { resolveLists } from "../../src/engine/list-dependencies.js";
import { nestValues } from "../../src/engine/list-values.js";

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

test("an invocation keeps its values when a reload binds new descriptors", async () => {
  const bind = (values: Readonly<Record<string, number>>, text: string) => {
    const limits = defineConstants(values);
    const greeting = definePrompt(text);
    bindDescriptorIdentity(limits, "reload.limits");
    bindDescriptorIdentity(greeting, "reload.greeting");
    return createApplicationContextResolver({
      constants: { "reload.limits": limits },
      prompts: { greeting },
      env: {},
    });
  };
  const target: InvocationTarget = {
    id: "reload.read",
    input: s.object({}),
    output: s.unknown(),
    dependencies: { constants: ["reload.limits"], prompts: ["reload.greeting"] } as never,
    handler: (_input, context) => {
      const { constants, prompts } = context as never as Record<
        "constants" | "prompts",
        { reload: Record<string, object> }
      >;
      return { limits: constants.reload.limits, greeting: prompts.reload.greeting };
    },
  };
  const running = bind({ max: 1 }, "old");
  const reloaded = bind({ limit: 2 }, "new");
  const signal = new AbortController().signal;
  const invoke = async (resolver: typeof running) => {
    const resolved = await resolver.resolve({ signal, log });
    return invokeFunction(target, {}, { hooks: { context: (() => resolved) as never } });
  };

  expect(await invoke(running)).toEqual({ limits: { max: 1 }, greeting: "old" });
  expect(await invoke(reloaded)).toEqual({ limits: { limit: 2 }, greeting: "new" });
});

test("a whole-service list has the constants the resolver knows, not a deleted or unserved one", async () => {
  const [kept, removed] = [defineConstants({ max: 1 }), defineConstants({ max: 2 })];
  bindDescriptorIdentity(kept, "whole.kept");
  bindDescriptorIdentity(removed, "whole.removed");
  const resolver = createApplicationContextResolver({ constants: { "whole.kept": kept }, env: {} });
  const resolved = await resolver.resolve({ signal: new AbortController().signal, log });
  const lists = resolveLists({ constants: ["whole.kept", "whole.removed"] });
  const nested = nestValues(lists, resolved.constants);

  expect(nested.constants).toEqual({ whole: { kept: { max: 1 } } });
});

test("values nested twice, as for a task, stay those of the resolver", async () => {
  const limits = defineConstants({ max: 1 });
  const greeting = definePrompt("old");
  bindDescriptorIdentity(limits, "twice.limits");
  bindDescriptorIdentity(greeting, "twice.greeting");
  const resolver = createApplicationContextResolver({
    constants: { "twice.limits": limits },
    prompts: { greeting },
    env: {},
  });
  const resolved = await resolver.resolve({ signal: new AbortController().signal, log });
  const listed = { constants: ["twice.limits"], prompts: ["twice.greeting"] };
  const first = nestValues(resolveLists(listed), resolved.constants, resolved.prompts);

  bindDescriptorIdentity(defineConstants({ limit: 2 }), "twice.limits");
  bindDescriptorIdentity(definePrompt("new"), "twice.greeting");
  const second = nestValues(
    resolveLists(listed),
    first.constants as Readonly<Record<string, object>>,
    first.prompts as object,
  );

  expect(second).toEqual({
    constants: { twice: { limits: { max: 1 } } },
    prompts: { twice: { greeting: "old" } },
  });
});

test("a listed descriptor is found by its own ID when the resolver has it under another key", async () => {
  const limits = defineConstants({ max: 1 });
  bindDescriptorIdentity(limits, "keyed.limits");
  const resolver = createApplicationContextResolver({ constants: { limits }, env: {} });
  const resolved = await resolver.resolve({ signal: new AbortController().signal, log });

  expect(nestValues(resolveLists({ constants: ["keyed.limits"] }), resolved.constants)).toEqual({
    constants: { keyed: { limits: { max: 1 } } },
    prompts: {},
  });
});
