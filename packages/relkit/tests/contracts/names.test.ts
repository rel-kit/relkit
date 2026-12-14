import { describe, expect, test } from "vitest";
import {
  camelCaseSegment,
  clientApiPaths,
  descriptorName,
  descriptorWord,
  nameOfStoredId,
} from "../../src/contracts/index.js";

describe("A descriptor has one name", () => {
  test("the file names it", () => {
    const file = "functions/create-order.function.ts";
    expect(descriptorWord({ file })).toBe("createOrder");
    expect(descriptorName({ service: "orders", file })).toBe("orders.createOrder");
  });

  test("the id names it", () => {
    const input = { service: "orders", id: "rateLimits", file: "cache/limits.cache.ts" };
    expect(descriptorWord(input)).toBe("rateLimits");
    expect(descriptorName(input)).toBe("orders.rateLimits");
  });

  test("an earlier dotted id keeps its segments, each in camelCase", () => {
    const input = { service: "orders", id: "orders.rate-limits", file: "rate-limits.cache.ts" };
    expect(descriptorName(input)).toBe("orders.rateLimits");
    expect(descriptorWord(input)).toBe("rateLimits");
    expect(nameOfStoredId("account.account-session")).toBe("account.accountSession");
  });

  test("segments without letters or digits and Windows paths", () => {
    expect(camelCaseSegment("--")).toBe("route");
    expect(camelCaseSegment("Rate_Limits")).toBe("rateLimits");
    expect(descriptorWord({ file: "src\\services\\orders\\prices.cache.ts" })).toBe("prices");
  });

  test("names agree with the browser client's paths", () => {
    const targets = ["orders.create-order", "account.account-session", "sales.place-order"];
    const paths = clientApiPaths(
      targets.map((target, index) => ({
        id: `route.post.r${index}`,
        method: "POST",
        path: `/r${index}`,
        targetFunctionId: target,
      })),
    );
    targets.forEach((target, index) =>
      expect(paths.get(`route.post.r${index}`)?.join(".")).toBe(nameOfStoredId(target)),
    );
  });
});
