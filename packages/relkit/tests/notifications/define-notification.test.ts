import { describe, expect, test } from "vitest";
import { defineNotification } from "../../src/app/notifications.js";
import { isDescriptor } from "../../src/contracts/index.js";
import { s } from "../../src/schema/index.js";

const input = s.object({ orderId: s.string(), carrier: s.string() });
const content = ({ orderId }: { readonly orderId: string }) => ({ title: `Order ${orderId}` });

/** Defines a notification from options TypeScript would refuse. */
function define(options: object): unknown {
  return defineNotification({ input, content, ...options } as never);
}

describe("defineNotification", () => {
  test("input and content alone reach the inbox, with push off", () => {
    const shipped = defineNotification({ id: "orderShipped", input, content });
    expect(isDescriptor(shipped, "notification")).toBe(true);
    expect(shipped).toMatchObject({ id: "orderShipped", urgency: "active", broadcast: false });
    expect(shipped.channels).toEqual({ inbox: true });
    expect("preference" in shipped).toBe(false);
    expect(
      shipped.content({ orderId: "ord_1", carrier: "DHL" }, { locale: "en", channel: "inbox" }),
    ).toEqual({
      title: "Order ord_1",
    });
  });

  test("the result is frozen, down to its channels and examples", () => {
    const shipped = defineNotification({
      input,
      content,
      channels: { push: { after: "2 minutes" } },
      sensitiveFields: ["carrier"],
      examples: { dhl: { orderId: "ord_1", carrier: "DHL" } },
    });
    for (const part of [
      shipped,
      shipped.channels,
      shipped.channels.push,
      shipped.sensitiveFields,
      shipped.examples,
      shipped.examples?.dhl,
    ])
      expect(Object.isFrozen(part)).toBe(true);
    expect(shipped.exampleOrder).toEqual(["dhl"]);
  });

  test.each([
    [
      "push beside the inbox",
      { channels: { push: true } },
      { inbox: true, push: { ttl: "1 day" } },
    ],
    [
      "push alone",
      { channels: { inbox: false, push: true } },
      { inbox: false, push: { ttl: "1 day" } },
    ],
    ["push written as off", { channels: { push: false } }, { inbox: true }],
    ["a broadcast", { broadcast: true }, { inbox: false, push: { ttl: "1 day" } }],
    [
      "a broadcast that asks for an inbox, which the check reports",
      { broadcast: true, channels: { inbox: true } },
      { inbox: true, push: { ttl: "1 day" } },
    ],
  ])("resolves %s", (_name, options, channels) => {
    expect(define(options)).toMatchObject({ channels });
    expect((define(options) as { readonly channels: object }).channels).toEqual(channels);
  });

  test("keeps the push options, with `connection` as the profile", () => {
    const provider = ({ orderId }: { readonly orderId: string }) => ({ thread_id: orderId });
    const collapseKey = ({ orderId }: { readonly orderId: string }) => orderId;
    const shipped = defineNotification({
      input,
      content,
      channels: {
        push: {
          connection: "app",
          after: "2 minutes",
          unless: "seen",
          ttl: "3 hours",
          collapseKey,
          provider,
        },
      },
    });
    expect(shipped.channels.push).toEqual({
      profile: "app",
      after: "2 minutes",
      unless: "seen",
      ttl: "3 hours",
      collapseKey,
      provider,
    });
  });

  test.each([
    ["an unknown option", { category: "orders" }, '"category" is not a defineNotification option.'],
    ["an input that is no schema", { input: {} }, "input must be a Standard Schema"],
    ["content that is no function", { content: { title: "Hi" } }, "content must be a function"],
    ["an unknown channel", { channels: { sms: true } }, '"sms" is not an option'],
    ["channels that are a list", { channels: ["push"] }, "channels must be an object"],
    ["an inbox that is no boolean", { channels: { inbox: "on" } }, "channels.inbox must be true"],
    ["an unknown push option", { channels: { push: { sound: "a" } } }, '"sound" is not an option'],
    [
      "a wait that is no duration",
      { channels: { push: { after: "soon" } } },
      "after must be a dur",
    ],
    ["a ttl that is no duration", { channels: { push: { ttl: 60 } } }, "ttl must be a duration"],
    ["an unknown unless", { channels: { push: { unless: "gone" } } }, '"seen" or "read"'],
    ["a fixed collapse key", { channels: { push: { collapseKey: "a" } } }, "collapseKey must be"],
    ["provider fields as text", { channels: { push: { provider: "a" } } }, "provider must be an"],
    ["an unknown preference", { preference: "optional" }, '"required" or "optIn"'],
    ["an unknown urgency", { urgency: "critical" }, "urgency must be"],
    ["a broadcast that is no boolean", { broadcast: "all" }, "broadcast must be true or false"],
    ["a sensitive field twice", { sensitiveFields: ["a", "a"] }, "must name each field once"],
    ["an empty sensitive field", { sensitiveFields: [" "] }, "must be non-empty names"],
    ["examples as a list", { examples: [] }, "examples must be an object"],
  ])("refuses %s", (_name, options, message) => {
    expect(() => define(options)).toThrow(TypeError);
    expect(() => define(options)).toThrow(message);
  });
});
