/** The cache of an import stores each key under its application ID, and passes the rest through. */
import { describe, expect, test } from "vitest";
import { importCacheSource } from "../../src/engine/cache-import-scope.js";

/** A class provider: its methods, capabilities and state live on the prototype or are private. */
class Provider {
  readonly calls: unknown[] = [];
  readonly #size = 3;
  size() {
    return this.#size;
  }
  get capabilities() {
    return { increment: true };
  }
  get(key: unknown) {
    this.calls.push(key);
    return "value";
  }
  set(key: unknown, value: unknown) {
    this.calls.push([key, value]);
  }
}

describe("importCacheSource", () => {
  test("scopes every keyed operation the provider has, called on the provider", () => {
    const provider = new Provider();
    const scoped = importCacheSource(provider, "paymentsEu.receipts") as Provider;
    expect(scoped.get("r-1")).toBe("value");
    scoped.set("r-1", 2);
    expect(provider.calls).toEqual([
      { cache: "paymentsEu.receipts", key: "r-1" },
      [{ cache: "paymentsEu.receipts", key: "r-1" }, 2],
    ]);
  });

  test("passes other properties through, getters included, and adds no missing operation", () => {
    const scoped = importCacheSource(new Provider(), "payments.receipts") as Record<
      string,
      unknown
    >;
    expect(scoped["capabilities"]).toEqual({ increment: true });
    expect(scoped["increment"]).toBeUndefined();
    expect(Object.isFrozen(scoped)).toBe(true);
    // The cache client copies its provider: a copy keeps the scoping and the rest.
    const copy = { ...scoped } as Record<string, unknown> & Provider;
    expect(copy["capabilities"]).toEqual({ increment: true });
    copy.get("r-2");
  });

  test("runs other methods on the provider, so private fields answer", () => {
    expect((importCacheSource(new Provider(), "payments.receipts") as Provider).size()).toBe(3);
  });

  test("leaves a value that is not a provider as it is", () => {
    expect(importCacheSource(undefined, "payments.receipts")).toBeUndefined();
  });
});
