import { expect, test } from "vitest";
import { defineEnv, env } from "../../src/config/index.js";
import { createApplicationContextResolver } from "../../src/app/context-resolver.js";
import { defineConstants, definePrompt } from "../../src/app/context-descriptors.js";
import { scopedConstantsOf } from "../../src/invocation/scoped-constants.js";

const noop = (): void => undefined;
const log = { trace: noop, debug: noop, info: noop, warn: noop, error: noop };
const context = { signal: new AbortController().signal, log };

test("caches static context values and resolves dynamic constants concurrently per invocation", async () => {
  const definition = defineEnv({ REGION: env.string() });
  const started: string[] = [];
  let calls = 0;
  const constants = defineConstants({
    literal: { enabled: true },
    region: definition.REGION,
    first: async () => {
      started.push("first");
      calls += 1;
      await Promise.resolve();
      return calls;
    },
    second: async () => {
      started.push("second");
      return "ready";
    },
  });
  const resolver = createApplicationContextResolver({
    constants: { application: constants },
    prompts: { support: definePrompt(["Be concise.", "Use tools."]) },
    env: { REGION: "eu-west-1" },
  });
  const first = await resolver.resolve(context);
  const second = await resolver.resolve(context);

  expect(started.slice(0, 2)).toEqual(["first", "second"]);
  expect(first.constants).toMatchObject({
    literal: { enabled: true },
    region: "eu-west-1",
    second: "ready",
  });
  expect(second.constants.first).not.toBe(first.constants.first);
  expect(first.prompts.support).toEqual(["Be concise.", "Use tools."]);
});

test("rejects an empty prompt", () => {
  expect(() => definePrompt([])).toThrow("nonempty text");
});

test("gives a key one descriptor has flat, and fails a flat read of a key two have", async () => {
  const resolver = createApplicationContextResolver({
    constants: {
      "billing.limits": defineConstants({ maxItems: 1, currency: "eur" }),
      "orders.limits": defineConstants({ maxItems: () => 2, pageSize: 20 }),
    },
    env: {},
  });
  const { constants } = await resolver.resolve(context);
  expect({ ...constants }).toEqual({ currency: "eur", pageSize: 20 });
  const read = () => constants.maxItems;
  expect(read).toThrow(
    'context.constants.maxItems is ambiguous: billing.limits and orders.limits each have the key "maxItems"',
  );
  expect(read).toThrow(
    expect.objectContaining({
      code: "RELKIT_DUPLICATE_CONSTANT",
      failure: expect.objectContaining({
        fix: expect.objectContaining({
          text: expect.stringContaining("constants.billing.limits.maxItems"),
        }),
      }),
    }),
  );
});

test("names what a list accepts when a stored ID is not a name", async () => {
  const failureOf = async (first: string, second: string) => {
    const resolver = createApplicationContextResolver({
      constants: { [first]: defineConstants({ max: 1 }), [second]: defineConstants({ max: 2 }) },
      env: {},
    });
    const { constants } = await resolver.resolve(context);
    try {
      return String(constants.max);
    } catch (error) {
      return (error as { failure: { fix: { text: string } } }).failure.fix.text;
    }
  };
  expect(await failureOf("limits", "orders.rate-limits")).toContain(
    'constants: ["orders.rateLimits"], and read context.constants.orders.rateLimits.max',
  );
  expect(await failureOf("caps", "limits")).toBe('Rename the key "max" in one of them.');
});

test("one descriptor under two IDs shares no key with itself", async () => {
  let calls = 0;
  const limits = defineConstants({ maxItems: () => (calls += 1) });
  const resolver = createApplicationContextResolver({
    constants: { "orders.limits": limits, "orders.caps": limits },
    env: {},
  });
  const { constants } = await resolver.resolve(context);
  expect(constants).toEqual({ maxItems: 1 });
  expect(scopedConstantsOf(constants)?.["orders.limits"]).toEqual({ maxItems: 1 });
  expect(scopedConstantsOf(constants)?.["orders.caps"]).toEqual({ maxItems: 1 });
  expect(scopedConstantsOf(constants)?.["orders.other"]).toBeUndefined();
});

test("accepts explicit source-disambiguating context descriptor IDs", () => {
  expect(definePrompt("Help", { id: "support.prompt" }).id).toBe("support.prompt");
  expect(defineConstants({ region: "eu" }, { id: "support.constants" }).id).toBe(
    "support.constants",
  );
});
