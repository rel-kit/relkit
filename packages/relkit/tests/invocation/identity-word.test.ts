/** A one-word `id` of a name-form service is bound under its service (design D1). */
import { describe, expect, test } from "vitest";
import { defineCache } from "../../src/cache/index.js";
import { bindDescriptorIdentity, getDescriptorIdentity } from "../../src/invocation/index.js";
import { s } from "../../src/schema/index.js";

describe("binding a name-form descriptor", () => {
  test("a cache without an id is unbound until the manifest binds it", () => {
    const prices = defineCache({ key: s.string(), value: s.number() });
    expect(prices.id.startsWith("unbound.")).toBe(true);
    bindDescriptorIdentity(prices, "orders.prices");
    expect(getDescriptorIdentity(prices)).toBe("orders.prices");
  });

  test("a one-word id binds under its service, and a different word does not", () => {
    const rateLimits = defineCache({ id: "rateLimits", key: s.string(), value: s.number() });
    expect(() => bindDescriptorIdentity(rateLimits, "orders.limits")).toThrow(/does not match/);
    bindDescriptorIdentity(rateLimits, "orders.rateLimits");
    expect(getDescriptorIdentity(rateLimits)).toBe("orders.rateLimits");
  });

  test("a dotted id must match exactly", () => {
    const old = defineCache({ id: "orders.rate-limits", key: s.string(), value: s.number() });
    expect(() => bindDescriptorIdentity(old, "billing.orders.rate-limits")).toThrow(
      /does not match/,
    );
  });
});
