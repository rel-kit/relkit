/**
 * What a send works out for a push before it stores anything: the options that are functions of the
 * input, the fields an adapter keeps for RelKit, the size, and the language of a device. A refusal
 * names the option and never what it holds.
 */
import { describe, expect, test } from "vitest";
import { defineNotification } from "../../src/app/notifications.js";
import type { ConfiguredPushEntry } from "../../src/notifications/configured-push.js";
import type { NotificationDescriptorAny } from "../../src/notifications/define-notification.types.js";
import { writtenLocale } from "../../src/notifications/service/languages.js";
import { pushMessageOf, pushOptionsOf } from "../../src/notifications/service/push-message.js";
import { s } from "../../src/schema/index.js";

const NAME = "orders.shipped";
const entry: ConfiguredPushEntry = {
  key: "default",
  adapter: "beacon",
  behavior: { targets: "device", addresses: ["token"], ownedFields: ["token", "topic"] },
};

/** A notification with these push options. */
const pushedWith = (push: object) =>
  defineNotification({
    input: s.object({ id: s.string() }),
    content: () => ({ title: "Text" }),
    channels: { push: push as never },
  }) as unknown as NotificationDescriptorAny;

const optionsOf = (push: object, given: ConfiguredPushEntry | undefined = entry) =>
  pushOptionsOf(NAME, pushedWith(push), { id: "secret" }, given);

const messageOf = (content: object, options = {}) =>
  pushMessageOf(
    NAME,
    pushedWith({}),
    { content: { title: "Text", ...content }, locale: "ar", maxBytes: 3_000 },
    options,
  );

describe("the options", () => {
  test("are worked out from the input", () => {
    const collapseKey = ({ id }: { id: string }) => `order-${id}`;
    const provider = ({ id }: { id: string }) => ({ thread_id: id });
    expect(optionsOf({ collapseKey, provider })).toEqual({
      collapseKey: "order-secret",
      provider: { thread_id: "secret" },
    });
    expect(optionsOf({ provider: { sound: "default" } })).toEqual({
      provider: { sound: "default" },
    });
    expect(optionsOf({})).toEqual({});
  });

  test.each([
    ["a function", () => ({ sound: "default", token: "secret" })],
    ["a value", { sound: "default", token: "secret" }],
  ])("a field RelKit sets is refused in %s", (_form, provider) => {
    const refused = () => optionsOf({ provider });
    expect(refused).toThrow(
      expect.objectContaining({ code: "RELKIT_NOTIFICATION_PROVIDER_OPTION" }),
    );
    expect(refused).toThrow(`${NAME} writes token in channels.push.provider`);
    expect(refused).not.toThrow("secret");
  });

  test("raw is not looked into, and without an entry no field is known to be kept", () => {
    const raw = { raw: { token: "newer" } };
    expect(optionsOf({ provider: raw })).toEqual({ provider: raw });
    const provider = { token: "text" };
    expect(pushOptionsOf(NAME, pushedWith({ provider }), {}, undefined)).toEqual({ provider });
  });

  test.each([
    ["collapseKey", () => 42, "It is not text"],
    ["provider", () => "secret", "It is not an object"],
    [
      "provider",
      () => {
        throw new RangeError("secret");
      },
      "It threw RangeError",
    ],
  ])("a %s that cannot be stored is refused", (option, value, problem) => {
    const refused = () => optionsOf({ [option]: value });
    expect(refused).toThrow(expect.objectContaining({ code: "RELKIT_NOTIFICATION_CONTENT" }));
    expect(refused).toThrow(`The ${option} of ${NAME} for push cannot be sent`);
    expect(refused).toThrow(problem);
    expect(refused).not.toThrow("secret");
  });
});

describe("the message", () => {
  test("holds the text, the notification and its options", () => {
    const content = { body: "Body", url: "/orders/1", data: { order: "1" } };
    expect(messageOf(content, { collapseKey: "order-1" })).toEqual({
      title: "Text",
      ...content,
      notification: NAME,
      urgency: "active",
      collapseKey: "order-1",
    });
    expect(messageOf({})).toEqual({
      title: "Text",
      data: {},
      notification: NAME,
      urgency: "active",
    });
  });

  test("counts bytes and not characters", () => {
    expect(() => messageOf({ body: "a".repeat(2_900) })).not.toThrow();
    // Two bytes each.
    expect(() => messageOf({ body: "ش".repeat(1_500) })).toThrow(
      expect.objectContaining({ code: "RELKIT_NOTIFICATION_PAYLOAD_TOO_LARGE" }),
    );
  });

  test.each([
    ["body", { body: "secret".repeat(600) }, {}],
    ["link", { url: `/${"secret".repeat(600)}` }, {}],
    ["data", { data: { a: "secret".repeat(600) } }, {}],
    ["provider", {}, { provider: { a: "secret".repeat(600) } }],
  ])("a large %s is refused without a word of it", (_part, content, options) => {
    const refused = () => messageOf(content, options);
    expect(refused).toThrow(
      /The push of orders\.shipped in ar has 3\d{3} bytes and may have 3000/u,
    );
    expect(refused).not.toThrow("secret");
  });
});

test.each([
  ["ar", "ar"],
  ["AR", "ar"],
  ["ar-EG", "ar"],
  ["pt", "pt-BR"],
  ["pt-br", "pt-BR"],
  ["fr", "en"],
  ["constructor", "en"],
  [null, "en"],
  [undefined, "en"],
])("a device in %s gets %s", (device, written) => {
  const props = { locales: ["en", "ar", "pt-BR"], defaultLocale: "en" };
  expect(writtenLocale(device, props)).toBe(written);
});
