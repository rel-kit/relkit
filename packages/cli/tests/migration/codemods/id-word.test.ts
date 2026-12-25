/** Rule `id-word`: each `id` of a name-form service becomes one word, by the table of design D1. */
import { describe, expect, test } from "bun:test";
import { idWordRule } from "../../../src/migration/code-rules/id-word.js";
import { testContext } from "./fixture.js";

const nameForm =
  'import { defineService } from "relkit";\nexport const orders = defineService({});\n';
const withMaps =
  'import { defineService } from "relkit";\nexport const orders = defineService({ functions: { createOrder } });\n';
const root = "src/services/orders";

function run(path: string, text: string, options: { maps?: boolean; accept?: boolean } = {}) {
  const sources = new Map([[`${root}/service.ts`, options.maps ? withMaps : nameForm]]);
  const context = testContext({
    sources,
    ...(options.accept ? { acceptIdentityChange: true } : {}),
  });
  const result = idWordRule.apply({ path, text }, context);
  expect(idWordRule.apply({ path, text: result.text }, context).text).toBe(result.text);
  return { text: result.text, messages: result.findings.map(({ message }) => message) };
}

const cache = (id: string) =>
  `import { defineCache } from "relkit";\nexport const rateLimits = defineCache({ id: ${JSON.stringify(id)}, key, value });\n`;

describe("id-word", () => {
  test("removes an id the file's word already gives", () => {
    const { text, messages } = run(
      `${root}/cache/rate-limits.cache.ts`,
      cache("orders.rateLimits"),
    );
    expect(text).toBe(
      'import { defineCache } from "relkit";\nexport const rateLimits = defineCache({ key, value });\n',
    );
    expect(messages).toEqual([]);
  });

  test("writes the word where the stored ID stays the same", () => {
    const { text } = run(`${root}/cache/limits.cache.ts`, cache("orders.rateLimits"));
    expect(text).toContain('id: "rateLimits"');
  });

  test("keeps and lists a dotted id the word would move, for a kind with keyed data", () => {
    const { text, messages } = run(
      `${root}/cache/rate-limits.cache.ts`,
      cache("orders.rate-limits"),
    );
    expect(text).toContain('id: "orders.rate-limits"');
    expect(messages).toEqual([
      'Kept id "orders.rate-limits": its entries are keyed by it. relkit migrate --accept-identity-change moves it to orders.rateLimits.',
    ]);
  });

  test("moves it with --accept-identity-change and says what is no longer reached", () => {
    const { text, messages } = run(
      `${root}/cache/rate-limits.cache.ts`,
      cache("orders.rate-limits"),
      {
        accept: true,
      },
    );
    expect(text).not.toContain("id:");
    expect(messages[0]).toContain("its entries under orders.rate-limits are no longer reached");
  });

  test("keeps a notification's dotted id, which its stored items name", () => {
    const { text, messages } = run(
      `${root}/notifications/order-shipped.notification.ts`,
      'import { defineNotification } from "relkit/notifications";\nexport const orderShipped = defineNotification({ id: "orders.order-shipped", input, content });\n',
    );
    expect(text).toContain('id: "orders.order-shipped"');
    expect(messages[0]).toContain("its inbox items and the users' choices are keyed by it");
  });

  test("moves a function's dotted id and lists it", () => {
    const text =
      'import { defineFunction } from "relkit";\nexport const createOrder = defineFunction({ id: "orders.create-order", handler });\n';
    const result = run(`${root}/functions/create-order.function.ts`, text);
    expect(result.text).not.toContain("id:");
    expect(result.messages).toEqual([
      "The function orders.create-order is stored as orders.createOrder.",
    ]);
  });

  test("leaves a service with member maps alone", () => {
    const { text, messages } = run(
      `${root}/cache/rate-limits.cache.ts`,
      cache("orders.rate-limits"),
      {
        maps: true,
      },
    );
    expect(text).toBe(cache("orders.rate-limits"));
    expect(messages).toEqual([]);
  });
});
