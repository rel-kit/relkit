/**
 * A channel's `dependencies` at definition (design D9): the descriptor keeps a frozen copy of the
 * lists; a malformed list, an unknown kind or a channel without an `authorize` guard is refused.
 */
import { expect, test } from "vitest";
import { defineChannel } from "../../src/realtime/channel.js";
import { s } from "../../src/schema/index.js";

const base = { params: s.object({}), events: { changed: s.object({}) } };
const authorize = () => true;

test("the descriptor keeps a frozen copy of the lists", () => {
  const lists = { databases: ["database"], functions: ["orders.isMember"] };
  const channel = defineChannel({ ...base, dependencies: lists, client: { authorize } } as never);
  const dependencies = (channel as { dependencies?: Record<string, readonly string[]> })
    .dependencies;
  expect(dependencies).toEqual(lists);
  expect(dependencies).not.toBe(lists);
  expect(Object.isFrozen(dependencies?.functions)).toBe(true);
});

test("a channel without dependencies has none", () => {
  expect("dependencies" in defineChannel({ ...base, client: { authorize } })).toBe(false);
});

test.each([
  ["no client", { dependencies: { functions: ["orders.isMember"] } }, /client.authorize/],
  [
    "a public client",
    { dependencies: { functions: ["orders.isMember"] }, client: { public: true } },
    /client.authorize/,
  ],
  ["an unknown kind", { dependencies: { constants: ["orders.limits"] }, client: { authorize } }],
  ["a list of non-names", { dependencies: { functions: [1] }, client: { authorize } }],
  ["a list that is not an object", { dependencies: ["orders.isMember"], client: { authorize } }],
])("%s is refused", (_name, options, message = /dependencies/) => {
  expect(() => defineChannel({ ...base, ...options } as never)).toThrow(message);
});
