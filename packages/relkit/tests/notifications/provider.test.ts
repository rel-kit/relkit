/** The push adapter contract: what `definePushBehavior` refuses, and what its entry loads. */
import { spawnSync } from "node:child_process";
import { resolve } from "node:path";
import { describe, expect, test } from "vitest";
import { definePushBehavior } from "../../src/notifications/provider.js";

describe("definePushBehavior", () => {
  test("the declaration is the behavior's value, readable as data", () => {
    const declared = {
      targets: "device",
      addresses: ["token", "fid"],
      audiences: { maxBytes: 1500, addressFields: ["devices"] },
      groups: true,
      ownedFields: ["token"],
    } as const;
    const behavior = definePushBehavior(declared);
    expect(JSON.parse(JSON.stringify(behavior.value))).toEqual(declared);
    expect(definePushBehavior({ targets: "user" }).value).toEqual({ targets: "user" });
  });

  test.each([
    ["no object", null, "must be an object"],
    ["an unknown target", { targets: "topic" }, 'targets must be "device" or "user"'],
    ["no address kind", { targets: "device" }, "addresses"],
    ["an empty list of addresses", { targets: "device", addresses: [] }, "addresses"],
    ["an unknown address", { targets: "device", addresses: ["email"] }, "addresses"],
    ["addresses with user targets", { targets: "user", addresses: ["token"] }, "addresses"],
    ["an unknown capability", { targets: "user", receipts: true }, '"receipts" is not'],
    ["a capability set to false", { targets: "user", cancel: false }, "cancel must be true"],
    ["an audience without a size", { targets: "user", audiences: {} }, "audiences"],
    ["an audience size of zero", { targets: "user", audiences: { maxBytes: 0 } }, "audiences"],
    [
      "an address field without a name",
      { targets: "user", audiences: { maxBytes: 9, addressFields: [""] } },
      "addressFields",
    ],
    ["an owned field without a name", { targets: "user", ownedFields: [""] }, "ownedFields"],
  ])("%s is refused", (_name, value, message) => {
    expect(() => definePushBehavior(value as never)).toThrow(TypeError);
    expect(() => definePushBehavior(value as never)).toThrow(message);
  });
});

/** The modules of `src/notifications` a fresh process holds after it imported one entry. */
function loadedBy(entry: string): readonly string[] {
  const folder = resolve(import.meta.dirname, "../../src/notifications");
  const script = `await import(process.argv[1]); console.log(JSON.stringify(Object.keys(require.cache)));`;
  const child = spawnSync("bun", ["-e", script, resolve(folder, entry)], { encoding: "utf8" });
  if (child.status !== 0) throw new Error(child.stderr);
  return (JSON.parse(child.stdout) as readonly string[])
    .filter((file) => file.startsWith(folder))
    .map((file) => file.slice(folder.length + 1));
}

describe("what relkit/notifications/provider loads", () => {
  test("the guard sees the service behind relkit/notifications", () => {
    expect(loadedBy("index.ts")).toContain("service/accept.function.ts");
  });

  test("the contract loads itself and no module of the service", () => {
    expect(loadedBy("provider.ts")).toEqual(["provider.ts"]);
  });
});
