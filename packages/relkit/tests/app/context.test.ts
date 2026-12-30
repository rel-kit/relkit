import { expect, test } from "vitest";
import { defineEnv, env } from "../../src/config/index.js";
import { createApplicationContextResolver } from "../../src/app/context-resolver.js";
import { defineConstants, definePrompt } from "../../src/app/context-descriptors.js";

const noop = (): void => undefined;
const log = { trace: noop, debug: noop, info: noop, warn: noop, error: noop };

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
  const context = { signal: new AbortController().signal, log };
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

test("rejects invalid prompts and duplicate constant keys", () => {
  expect(() => definePrompt([])).toThrow("nonempty text");
  const register = () =>
    createApplicationContextResolver({
      constants: {
        first: defineConstants({ duplicate: 1 }),
        second: defineConstants({ duplicate: 2 }),
      },
      env: {},
    });
  expect(register).toThrow('Constant "duplicate" is registered more than once');
  expect(register).toThrow(expect.objectContaining({ code: "RELKIT_DUPLICATE_CONSTANT" }));
});

test("accepts explicit source-disambiguating context descriptor IDs", () => {
  expect(definePrompt("Help", { id: "support.prompt" }).id).toBe("support.prompt");
  expect(defineConstants({ region: "eu" }, { id: "support.constants" }).id).toBe(
    "support.constants",
  );
});
