/**
 * `send` before anything is stored: who may be told, the input's schema, what `content` may return,
 * and that a refusal names the field and never what it holds.
 */
import { describe, expect, test, vi } from "vitest";
import { defineNotification } from "../../src/app/notifications.js";
import { createNotificationClient } from "../../src/notifications/client.js";
import type { NotificationReceipt } from "../../src/notifications/client.types.js";
import type { DefineNotificationOptions } from "../../src/notifications/define-notification.types.js";
import type { AcceptInput } from "../../src/notifications/service/accept-input.js";
import { s } from "../../src/schema/index.js";

const input = s.object({ text: s.string() });
type Options = Partial<DefineNotificationOptions<string, typeof input>>;

/** A client over a service that records what reaches it. */
function clientOf(options: Options = {}) {
  const cancel = vi.fn(async ({ id }: { readonly id: string }) => ({
    id,
    inbox: "removed" as const,
    push: { stopped: 1, recalling: 0, sent: 0 },
  }));
  const accept = vi.fn(async ({ users, audience }: AcceptInput) =>
    (audience === undefined ? users : ["broadcast"]).map((id): NotificationReceipt => ({
      id,
      duplicate: false,
      channels: { inbox: "stored", push: "off" },
    })),
  );
  const notification = defineNotification({
    input,
    content: ({ text }: { readonly text: string }) => ({ title: text }),
    ...options,
  } as never);
  const client = createNotificationClient("orders.shipped", notification, {
    defaultLocale: "en",
    accept,
    cancel,
  });
  return { accept, cancel, client, send: (given: object) => client.send(given as never) };
}
const users = (count: number) => Array.from({ length: count }, (_, index) => `user-${index}`);

describe("the users", () => {
  test("one ID gives one receipt, and a list gives one per user without repeats", async () => {
    const { send } = clientOf();
    expect(await send({ to: "ada", input: { text: "a" } })).toMatchObject({ id: "ada" });
    expect(await send({ to: ["bo", "ada", "bo"], input: { text: "a" } })).toMatchObject([
      { id: "bo" },
      { id: "ada" },
    ]);
  });

  test.each([
    [[], "0 users"],
    [users(501), "501 users"],
    ["", "a user without an ID"],
    [["ada", ""], "a user without an ID"],
    [undefined, "a user without an ID"],
  ])("%# is refused", async (to, found) => {
    const { accept, send } = clientOf();
    await expect(send({ to, input: { text: "a" } })).rejects.toMatchObject({
      code: "RELKIT_NOTIFICATION_RECIPIENTS",
      message: expect.stringContaining(`orders.shipped was sent to ${found}, so nothing`),
    });
    expect(accept).not.toHaveBeenCalled();
  });
});

describe("the audience of a broadcast", () => {
  const broadcast = () => clientOf({ broadcast: true, channels: { push: true } } as never);

  test.each([[{ group: "staff" }], [{ provider: { segment: "Active", tags: ["a", "b"] } }]])(
    "%o reaches the service as it is, and gives one receipt",
    async (to) => {
      const { accept, send } = broadcast();
      expect(await send({ to, input: { text: "a" } })).toMatchObject({ id: "broadcast" });
      expect(accept.mock.calls[0]?.[0]).toMatchObject({ users: [], audience: to });
    },
  );

  test.each([["ada"], [["ada"]], [{}], [undefined], [{ group: "staff", provider: "x" }]])(
    "%o is refused",
    async (to) => {
      const { accept, send } = broadcast();
      const refused = send({ to, input: { text: "a" } });
      await expect(refused).rejects.toMatchObject({ code: "RELKIT_NOTIFICATION_RECIPIENTS" });
      await expect(refused).rejects.not.toThrow("ada");
      expect(accept).not.toHaveBeenCalled();
    },
  );

  test.each([[""], ["two words"], ["a/b"], ["x".repeat(101)], ["."], [".."]])(
    "the group %o has a name no provider holds",
    async (group) => {
      const { accept, send } = broadcast();
      await expect(send({ to: { group }, input: { text: "a" } })).rejects.toMatchObject({
        code: "RELKIT_NOTIFICATION_GROUP",
      });
      expect(accept).not.toHaveBeenCalled();
    },
  );

  test.each(["...", ".a", "a..b"])(
    "the group %o is sent to: only . and .. are refused",
    async (group) => {
      const { accept, send } = broadcast();
      await send({ to: { group }, input: { text: "a" } });
      expect(accept).toHaveBeenCalledOnce();
    },
  );

  test("is refused for a notification that goes to users", async () => {
    const { send } = clientOf();
    await expect(send({ to: { group: "staff" }, input: { text: "a" } })).rejects.toMatchObject({
      code: "RELKIT_NOTIFICATION_RECIPIENTS",
    });
  });
});

test("cancel names the notification, so an ID of another one finds nothing", async () => {
  const { cancel, client } = clientOf();
  expect(await client.cancel("ntf_1")).toMatchObject({ id: "ntf_1", inbox: "removed" });
  expect(cancel).toHaveBeenCalledWith({ notification: "orders.shipped", id: "ntf_1" });
});

describe("an ID its column cannot hold", () => {
  test.each([
    ["to", { to: ["ada", "x".repeat(256)] }],
    ["idempotencyKey", { to: "ada", idempotencyKey: "x".repeat(256) }],
  ])("%s is refused without its value", async (field, given) => {
    const { accept, send } = clientOf();
    const refused = send({ ...given, input: { text: "a" } });
    await expect(refused).rejects.toMatchObject({
      code: "RELKIT_NOTIFICATION_TOO_LONG",
      message: expect.stringContaining(`orders.shipped got ${field} with more than 255 characters`),
    });
    await expect(refused).rejects.not.toThrow("xxx");
    expect(accept).not.toHaveBeenCalled();
  });

  test("is counted in characters, as the databases count", async () => {
    const { accept, send } = clientOf();
    const longest = "\u{1f4e6}".repeat(255);
    await send({ to: longest, idempotencyKey: longest, input: { text: "a" } });
    expect(accept).toHaveBeenCalledOnce();
  });
});

test("an input its schema refuses reaches neither content nor the service", async () => {
  const content = vi.fn(() => ({ title: "Text" }));
  const { accept, send } = clientOf({ content });
  await expect(send({ to: "ada", input: { text: 1 } })).rejects.toMatchObject({
    name: "SchemaValidationError",
  });
  expect(content).not.toHaveBeenCalled();
  expect(accept).not.toHaveBeenCalled();
});

describe("the text", () => {
  test("is written once per channel, and the service gets each", async () => {
    const content = vi.fn((_input: unknown, { channel, locale }: Record<string, string>) => ({
      title: `${channel} ${locale}`,
    }));
    const { accept, send } = clientOf({ content: content as never, channels: { push: true } });
    await send({ to: "ada", input: { text: "a" }, locale: "ar" });
    expect(content).toHaveBeenCalledTimes(2);
    expect(accept.mock.calls[0]?.[0].texts).toEqual({
      inbox: { title: "inbox ar" },
      push: { title: "push ar" },
    });
  });

  test("of a push alone is given too, in the default language", async () => {
    const { accept, send } = clientOf({
      content: ((_input: unknown, { channel, locale }: Record<string, string>) => ({
        title: `${channel} ${locale}`,
      })) as never,
      channels: { inbox: false, push: true },
    });
    await send({ to: "ada", input: { text: "a" } });
    expect(accept.mock.calls[0]?.[0].texts).toEqual({ push: { title: "push en" } });
  });

  test.each(["/", "/orders/1?tab=a#b", "https://example.com/a"])("may lead to %s", async (url) => {
    const { accept, send } = clientOf({ content: () => ({ title: "Text", url }) });
    await send({ to: "ada", input: { text: "a" } });
    expect(accept.mock.calls[0]?.[0].texts.inbox?.url).toBe(url);
  });

  test.each([
    { title: "Text", url: "javascript:alert('secret')" },
    { title: "Text", url: "//evil.example/secret" },
    { title: "Text", url: "/\\evil.example/secret" },
    { title: "Text", url: "/\t/evil.example/secret" },
    { title: "Text", url: "http://example.com/secret" },
    { title: "Text", url: "secret" },
    { title: "Text", imageUrl: "/secret.png" },
    { title: "Text", data: { secret: 1 } },
    { title: " " },
    { body: "secret" },
    undefined,
    Promise.resolve({ title: "secret" }),
  ])("%# is refused without a word of it", async (value) => {
    const { accept, send } = clientOf({ content: (() => value) as never });
    const refused = await send({ to: "ada", input: { text: "a" } }).then(
      () => undefined,
      (error: unknown) => error as Error,
    );
    expect(refused).toMatchObject({
      code: "RELKIT_NOTIFICATION_CONTENT",
      message: expect.stringContaining("The content of orders.shipped for inbox"),
    });
    expect(refused?.message).not.toMatch(/evil|alert|secret\b(?!:)/u);
    expect(accept).not.toHaveBeenCalled();
  });

  test("that throws is refused without what it threw, which may quote the input", async () => {
    const { send } = clientOf({
      content: () => {
        throw new RangeError("secret");
      },
    });
    const refused = send({ to: "ada", input: { text: "a" } });
    await expect(refused).rejects.toThrow("It threw RangeError");
    await expect(refused).rejects.not.toThrow("secret");
  });
});
