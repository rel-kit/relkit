/** What each field of RelKit's message becomes in OneSignal's, and the notification's own over it. */
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { adapter, context, message, sent, USER } from "./fixture.js";
import { startOneSignalStub, type OneSignalStub } from "./onesignal-stub.js";

let stub: OneSignalStub;
beforeAll(async () => {
  stub = await startOneSignalStub();
});
afterAll(() => stub.stop());

test("a push is one request with the app key, whatever the identity key is", async () => {
  const provider = await adapter(stub, { identityKey: stub.account.identityKey });

  const result = await provider.send(message(), USER, context());

  expect(stub.calls).toHaveLength(1);
  expect(stub.calls[0]).toMatchObject({
    method: "POST",
    path: "/notifications",
    authorization: `Key ${stub.account.apiKey}`,
  });
  expect(result).toEqual({ status: "accepted", id: "00000000-0000-4000-8000-000000000001" });
});

test("the whole message", async () => {
  const request = await sent(stub, {
    body: "Before noon",
    url: "https://shop.example/orders/27",
    imageUrl: "https://shop.example/parcel.png",
    data: { orderId: "27" },
    collapseKey: "order-27",
  });

  expect(request).toEqual({
    app_id: stub.account.appId,
    target_channel: "push",
    include_aliases: { external_id: ["user/1"] },
    idempotency_key: "0198c0de-0000-7000-8000-000000000001",
    headings: { en: "Parcel 27 left" },
    contents: { en: "Before noon" },
    url: "https://shop.example/orders/27",
    big_picture: "https://shop.example/parcel.png",
    chrome_web_image: "https://shop.example/parcel.png",
    ios_attachments: { image: "https://shop.example/parcel.png" },
    data: { orderId: "27" },
    priority: 10,
    ios_interruption_level: "active",
    collapse_id: "order-27",
    web_push_topic: "order-27",
    ttl: 3_600,
    name: "orders.shipped",
  });
});

test("a title alone is the contents, which OneSignal needs", async () => {
  const request = await sent(stub);

  expect(request.contents).toEqual({ en: "Parcel 27 left" });
  for (const field of ["headings", "url", "data", "big_picture", "collapse_id"])
    expect(request).not.toHaveProperty(field);
});

test.each([
  ["passive", 5, "passive"],
  ["active", 10, "active"],
  ["timeSensitive", 10, "time_sensitive"],
] as const)("urgency %s", async (urgency, priority, level) => {
  expect(await sent(stub, { urgency })).toMatchObject({ priority, ios_interruption_level: level });
});

test("a lifetime over four weeks is four weeks, and a long name is cut", async () => {
  const notification = `orders.${"x".repeat(200)}`;

  const request = await sent(stub, { ttlSeconds: 90 * 86_400, notification });

  expect(request).toMatchObject({ ttl: 2_419_200, name: notification.slice(0, 128) });
});

test("a collapse key over 64 bytes becomes a hash, one for each key", async () => {
  const id = async (collapseKey: string) => (await sent(stub, { collapseKey })).collapse_id;

  expect(await id("x".repeat(64))).toBe("x".repeat(64));
  const long = await id(`${"x".repeat(70)}1`);
  expect(long).toMatch(/^[0-9a-f]{64}$/u);
  expect(await id(`${"x".repeat(70)}2`)).not.toBe(long);
  // 40 characters, and 80 bytes.
  expect(await id("ط".repeat(40))).toMatch(/^[0-9a-f]{64}$/u);
});

describe("a text that looks like OneSignal's template language", () => {
  test("is sent so that OneSignal shows it as written", async () => {
    const request = await sent(stub, {
      title: "50% off {this week}",
      body: "Ada wrote {{ user.email }}",
      data: { note: "{{ user.email }}" },
    });

    expect(request.headings).toEqual({ en: "50% off {this week}" });
    expect(request.contents).toEqual({ en: "{% raw %}Ada wrote {{ user.email }}{% endraw %}" });
    expect(request.data).toEqual({ note: "{{ user.email }}" });
  });

  test("cannot end that by itself", async () => {
    const { contents } = await sent(stub, { title: "{%- endraw %}{{ user.email }}" });

    expect(contents).toEqual({ en: "{% raw %}{ %- endraw %}{{ user.email }}{% endraw %}" });
  });

  test("opens the same address, without braces", async () => {
    const request = await sent(stub, { url: "https://shop.example/find?q={{user.email}}" });

    expect(request.url).toBe("https://shop.example/find?q=%7B%7Buser.email%7D%7D");
  });

  test("is left to the notification in its own fields", async () => {
    const contents = { en: "Hi {{ user.tags.name }}" };

    expect(await sent(stub, { provider: { contents } })).toHaveProperty("contents", contents);
  });
});

describe("provider", () => {
  test("a field wins, an object is merged and a list replaces", async () => {
    const request = await sent(stub, {
      body: "Before noon",
      data: { orderId: "27" },
      provider: {
        headings: { en: "Another" },
        data: { extra: "1" },
        priority: 5,
        android_channel_id: "orders",
        buttons: [{ id: "track", text: "Track" }],
      },
    });

    expect(request).toMatchObject({
      headings: { en: "Another" },
      contents: { en: "Before noon" },
      data: { orderId: "27", extra: "1" },
      priority: 5,
      android_channel_id: "orders",
      buttons: [{ id: "track", text: "Track" }],
    });
  });

  test.each([
    ["template_id", { template_id: "t-1" }],
    ["raw.template_id", { raw: { template_id: "t-1" } }],
  ])("%s leaves out the text, which OneSignal would show in its place", async (_name, provider) => {
    const request = await sent(stub, { body: "Before noon", provider });

    expect(request.template_id).toBe("t-1");
    expect(request).not.toHaveProperty("headings");
    expect(request).not.toHaveProperty("contents");
    expect(request).toHaveProperty("ttl", 3_600);
  });

  test("raw is laid on last", async () => {
    const request = await sent(stub, {
      provider: { priority: 5, raw: { priority: 10, a_newer_field: true } },
    });

    expect(request).toMatchObject({ priority: 10, a_newer_field: true });
    expect(request).not.toHaveProperty("raw");
  });

  test("raw cannot send the push to somebody else, nor through another app", async () => {
    const request = await sent(stub, {
      provider: {
        raw: {
          app_id: "another",
          target_channel: "email",
          idempotency_key: "another",
          included_segments: ["All"],
          include_external_user_ids: ["user_2"],
          include_player_ids: ["p-1"],
          filters: [{ field: "country", relation: "=", value: "EG" }],
        },
      },
    });

    expect(request).toMatchObject({
      app_id: stub.account.appId,
      target_channel: "push",
      idempotency_key: "0198c0de-0000-7000-8000-000000000001",
      include_aliases: { external_id: ["user/1"] },
    });
    for (const field of [
      "included_segments",
      "include_external_user_ids",
      "include_player_ids",
      "filters",
    ])
      expect(request).not.toHaveProperty(field);
  });
});
