import { describe, expect, test } from "bun:test";
import { bindingCount, providerHealth, provenance } from "./provider-provenance";

describe("where a provider binding comes from", () => {
  test("says a connected binding reads its values from the environment", () => {
    expect(provenance("connected")).toEqual({
      label: "connected",
      text: "Connected: its values come from the environment.",
    });
  });

  test("reads an unknown kind as it was reported", () => {
    expect(provenance("hosted")).toMatchObject({ label: "hosted" });
    expect(provenance(undefined)).toMatchObject({ label: "not reported" });
  });

  test("counts the bindings, never their health", () => {
    expect(bindingCount(3)).toBe("3 bindings");
    expect(bindingCount(1)).toBe("1 binding");
    expect(bindingCount(0)).toBe("0 bindings");
  });
});

describe("the health a provider binding reports", () => {
  const buckets = [
    { id: "assets", profile: "default", state: "ready" },
    { id: "archive", profile: "custom", state: "degraded" },
    { id: "broken", profile: "broken", state: "unavailable" },
  ];

  test("takes the reported state of the resources that use the binding's profile", () => {
    expect(providerHealth("bucket", "default", { bucket: buckets, cache: [] })).toBe("ready");
    expect(providerHealth("bucket", "custom", { bucket: buckets, cache: [] })).toBe("degraded");
    expect(providerHealth("bucket", "broken", { bucket: buckets, cache: [] })).toBe("unavailable");
  });

  test("the worst state among several resources wins", () => {
    const mixed = [
      { id: "a", profile: "default", state: "ready" },
      { id: "b", profile: "default", state: "unavailable" },
      { id: "c", profile: "default", state: "degraded" },
    ];
    expect(providerHealth("bucket", "default", { bucket: mixed, cache: [] })).toBe("unavailable");
  });

  test("a binding nothing reports on has no health", () => {
    expect(providerHealth("bucket", "missing", { bucket: buckets, cache: [] })).toBeUndefined();
    expect(providerHealth("database", "default", { bucket: buckets, cache: [] })).toBeUndefined();
    expect(providerHealth("cache", "default", { bucket: buckets, cache: [] })).toBeUndefined();
  });

  test("a state the API does not define is shown as reported", () => {
    expect(
      providerHealth("bucket", "p", {
        bucket: [{ id: "x", profile: "p", state: "failed" }],
        cache: [],
      }),
    ).toBe("failed");
  });
});
