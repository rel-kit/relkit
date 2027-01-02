/**
 * The handler table of a development server: a swap replaces the handlers and the resolver of their
 * constants together, and an invocation that took the earlier generation keeps both.
 */
import { expect, test } from "vitest";
import { createApplicationContextResolver, defineConstants } from "../../src/app/index.js";
import { createHandlerTable, type HandlerGeneration } from "../../src/app/host.js";

const noop = (): void => undefined;
const log = { trace: noop, debug: noop, info: noop, warn: noop, error: noop };

/** One generation with one handler and one constants descriptor. */
const generationOf = (handler: () => string, values: Readonly<Record<string, number>>) => {
  const handlers = { "alpha.read": handler };
  const registry = Object.assign(new Map(Object.entries(handlers)), {
    graphHash: "hash",
    functionIds: ["alpha.read"],
    handlers,
    targets: {},
  });
  const contextResolver = createApplicationContextResolver({
    constants: { "alpha.limits": defineConstants(values) },
    env: {},
  });
  return { registry, contextResolver } satisfies HandlerGeneration;
};

const constantsOf = async (generation: HandlerGeneration) =>
  (await generation.contextResolver.resolve({ signal: new AbortController().signal, log }))
    .constants;

test("a swap replaces the handlers and the constants together", async () => {
  const first = () => "first";
  const second = () => "second";
  const manifest = { functions: { "alpha.read": first }, targets: {} };
  const table = createHandlerTable(generationOf(first, { max: 1 }), manifest);

  const running = table.current;
  table.swap(generationOf(second, { limit: 2 }), {
    functions: { "alpha.read": second },
    targets: {},
  });

  expect(table.generation).toBe(1);
  expect(table.registry.get("alpha.read")).toBe(second);
  expect(manifest.functions["alpha.read"]).toBe(second);
  expect(await constantsOf(table.current)).toEqual({ limit: 2 });

  expect(running.registry.get("alpha.read")).toBe(first);
  expect(await constantsOf(running)).toEqual({ max: 1 });
});
