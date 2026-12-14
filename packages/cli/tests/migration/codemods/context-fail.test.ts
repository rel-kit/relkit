/**
 * Rule `context-fail` (design D11): a returned or thrown `new <error>(...)` and a returned
 * `fail(<error>, data)` become `context.fail("<name>", data)`, the errors are listed by name, unused
 * imports go, and what the rule cannot follow stays with a finding. A second run changes nothing.
 */
import { describe, expect, test } from "bun:test";
import { contextFailRule } from "../../../src/migration/code-rules/context-fail.js";
import { testContext } from "./fixture.js";

const orders = "src/services/orders";
const base = {
  [`${orders}/errors/order-not-found.error.ts`]:
    'import { defineError } from "relkit";\nexport const orderNotFound = defineError({ id: "orders.not-found", data, message: "Missing" });\n',
  [`${orders}/errors/declined.error.ts`]:
    'import { defineError } from "relkit";\nexport const declined = defineError({ id: "orders.declined", data, message: "Declined" });\n',
};
const get = `${orders}/functions/get.function.ts`;

/** Runs the rule over every file and checks that a second run changes nothing. */
function migrate(text: string) {
  const sources = new Map(Object.entries({ ...base, [get]: text }));
  const context = testContext({ sources });
  const result = contextFailRule.apply({ path: get, text }, context);
  const again = contextFailRule.apply({ path: get, text: result.text }, context);
  expect(again.text).toBe(result.text);
  return { text: result.text, messages: result.findings.map(({ message }) => message) };
}

describe("context-fail", () => {
  test("returned and thrown raises become context.fail and the errors are named", () => {
    const { text, messages } = migrate(`import { defineFunction, fail } from "relkit";
import { orderNotFound } from "../errors/order-not-found.error.js";
import { declined } from "../errors/declined.error.js";
export const get = defineFunction({
  input,
  output,
  errors: [orderNotFound, declined],
  handler: async (input, context) => {
    if (input.a) throw new orderNotFound({ orderId: input.id });
    if (input.b) return fail(declined, { reason: "card" });
    return context.database.orders.find(input.id);
  },
});
`);
    expect(text).toBe(`import { defineFunction } from "relkit";
export const get = defineFunction({
  input,
  output,
  errors: ["orders.notFound", "orders.declined"],
  handler: async (input, context) => {
    if (input.a) throw context.fail("orders.notFound", { orderId: input.id });
    if (input.b) return context.fail("orders.declined", { reason: "card" });
    return context.database.orders.find(input.id);
  },
});
`);
    expect(messages).toEqual([
      "Raised the declared errors with context.fail and listed them by name: orders.notFound, orders.declined.",
    ]);
  });

  test("a handler without a context parameter gets one", () => {
    const { text } = migrate(`import { defineTask } from "relkit";
import { orderNotFound } from "../errors/order-not-found.error.js";
export const settle = defineTask({
  errors: [orderNotFound],
  async handler(input) {
    return new orderNotFound({ orderId: input.id });
  },
});
`);
    expect(text).toBe(`import { defineTask } from "relkit";
export const settle = defineTask({
  errors: ["orders.notFound"],
  async handler(input, context) {
    return context.fail("orders.notFound", { orderId: input.id });
  },
});
`);
  });

  test("a raise the rule cannot follow stays with its import, and the finding says where", () => {
    const before = `import { defineFunction } from "relkit";
import { orderNotFound } from "../errors/order-not-found.error.js";
export const get = defineFunction({
  errors: [orderNotFound],
  handler: async (input, context) => {
    const error = new orderNotFound({ orderId: input.id });
    if (input.a) return error;
    return input.items.map(() => new orderNotFound({ orderId: "x" }))[0];
  },
});
`;
    const { text, messages } = migrate(before);
    expect(text).toBe(before);
    expect(messages).toHaveLength(2);
    expect(messages[0]).toContain("This raise stays");
  });

  test("an error with no name and a destructured context keep the earlier form", () => {
    const unnamed = `import { defineFunction } from "relkit";
import { orderNotFound } from "some-package";
export const get = defineFunction({
  errors: [orderNotFound],
  handler: async (input) => {
    throw new orderNotFound({ orderId: input.id });
  },
});
`;
    const first = migrate(unnamed);
    expect(first.text).toBe(unnamed);
    expect(first.messages[0]).toContain("The errors stay.");
    const destructured = unnamed
      .replace('"some-package"', '"../errors/order-not-found.error.js"')
      .replace("async (input)", "async (input, { log })");
    const second = migrate(destructured);
    expect(second.text).toBe(destructured);
    expect(second.messages[0]).toContain("context is destructured");
  });
});
