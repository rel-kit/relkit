/** What each field of RelKit's message becomes in FCM's, and the notification's own fields over it. */
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { NOW, startFcmStub, type FcmStub } from "./fcm-stub.js";
import { adapter, context, FID, message, sent, TOKEN } from "./fixture.js";

let stub: FcmStub;
beforeAll(async () => {
  stub = await startFcmStub();
});
afterAll(() => stub.stop());

const EXPIRES = String(NOW / 1_000 + 3_600);

test("a push is one request to the project's v1 endpoint with a bearer token", async () => {
  const provider = await adapter(stub);

  const result = await provider.send(message(), TOKEN, context());

  const request = stub.requests.at(-1);
  expect(request).toMatchObject({ method: "POST", path: "/v1/projects/shop-test/messages:send" });
  expect(request?.authorization).toMatch(/^Bearer access-token-\d+$/u);
  expect(result).toEqual({
    status: "accepted",
    id: `projects/shop-test/messages/${stub.requests.length}`,
  });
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
    message: {
      token: "token:1",
      notification: {
        title: "Parcel 27 left",
        body: "Before noon",
        image: "https://shop.example/parcel.png",
      },
      data: { orderId: "27", url: "https://shop.example/orders/27" },
      android: {
        priority: "HIGH",
        ttl: "3600s",
        collapse_key: "order-27",
        notification: { tag: "order-27" },
      },
      apns: {
        headers: {
          "apns-priority": "10",
          "apns-expiration": EXPIRES,
          "apns-collapse-id": "order-27",
        },
        payload: { aps: { "interruption-level": "active" } },
      },
      webpush: {
        headers: { Urgency: "normal", TTL: "3600", Topic: "order-27" },
        fcm_options: { link: "https://shop.example/orders/27" },
      },
      fcm_options: { analytics_label: "orders.shipped" },
    },
  });
});

test("a title alone leaves out what the message does not have", async () => {
  const { message: request } = await sent(stub);

  expect(request.notification).toEqual({ title: "Parcel 27 left" });
  expect(request).not.toHaveProperty("data");
  expect(request.android).toEqual({ priority: "HIGH", ttl: "3600s" });
  expect(request.webpush).toEqual({ headers: { Urgency: "normal", TTL: "3600" } });
});

test("an installation ID is the field fid", async () => {
  const provider = await adapter(stub);

  await provider.send(message(), FID, context());

  const { message: request } = stub.requests.at(-1)?.body as { message: object };
  expect(request).toHaveProperty("fid", "fid-1");
  expect(request).not.toHaveProperty("token");
});

test.each([
  ["passive", "NORMAL", "5", "passive", "low"],
  ["active", "HIGH", "10", "active", "normal"],
  ["timeSensitive", "HIGH", "10", "time-sensitive", "high"],
] as const)("urgency %s", async (urgency, android, apns, level, web) => {
  const { message: request } = await sent(stub, { urgency });

  expect(request).toMatchObject({
    android: { priority: android },
    apns: {
      headers: { "apns-priority": apns },
      payload: { aps: { "interruption-level": level } },
    },
    webpush: { headers: { Urgency: web } },
  });
});

test("a link that is not https stays in data and out of webpush, which FCM would refuse", async () => {
  const url = "http://localhost:3000/orders/1";

  const { message: request } = await sent(stub, { url });

  expect(request.data).toEqual({ url });
  expect(request.webpush).not.toHaveProperty("fcm_options");
});

test("a lifetime over four weeks is four weeks", async () => {
  const { message: request } = await sent(stub, { ttlSeconds: 90 * 86_400 });

  expect(request).toMatchObject({
    android: { ttl: "2419200s" },
    apns: { headers: { "apns-expiration": String(NOW / 1_000 + 2_419_200) } },
    webpush: { headers: { TTL: "2419200" } },
  });
});

test("a key that a header cannot hold becomes a hash there, one for each key", async () => {
  const headers = async (collapseKey: string) => {
    const { message: request } = await sent(stub, { collapseKey });
    const { android, apns, webpush } = request as never as {
      android: { collapse_key: string };
      apns: { headers: Record<string, string> };
      webpush: { headers: Record<string, string> };
    };
    expect(android.collapse_key).toBe(collapseKey);
    return [apns.headers["apns-collapse-id"], webpush.headers.Topic];
  };

  // Apple takes 64 bytes, and a push service 32 characters of URL-safe Base64.
  const dotted = await headers("order.27");
  expect(dotted[0]).toBe("order.27");
  expect(dotted[1]).toMatch(/^[\w-]{32}$/u);
  const long = await headers(`${"x".repeat(70)}1`);
  expect(long[0]).toMatch(/^[\w-]{32}$/u);
  expect(await headers(`${"x".repeat(70)}2`)).not.toEqual(long);
  expect((await headers("طلب"))[0]).toMatch(/^[\w-]{32}$/u);
});

test("a name FCM does not take as a label sends none", async () => {
  const { message: request } = await sent(stub, { notification: `orders.${"x".repeat(50)}` });

  expect(request).not.toHaveProperty("fcm_options");
});

test("validateOnly asks FCM to check the message and deliver none", async () => {
  expect(await sent(stub, {}, { validateOnly: true })).toHaveProperty("validate_only", true);
  expect(await sent(stub, {}, { validateOnly: false })).not.toHaveProperty("validate_only");
});

describe("provider", () => {
  test("a field wins, an object is merged and a list replaces", async () => {
    const { message: request } = await sent(stub, {
      collapseKey: "order-27",
      data: { orderId: "27" },
      provider: {
        notification: { title: "Another" },
        data: { extra: "1" },
        android: { priority: "NORMAL", notification: { channel_id: "orders" } },
        apns: { payload: { aps: { badge: 1 } } },
        webpush: { notification: { actions: [{ action: "track", title: "Track" }] } },
      },
    });

    expect(request).toMatchObject({
      notification: { title: "Another" },
      data: { orderId: "27", extra: "1" },
      android: {
        priority: "NORMAL",
        ttl: "3600s",
        notification: { tag: "order-27", channel_id: "orders" },
      },
      apns: { payload: { aps: { badge: 1, "interruption-level": "active" } } },
      webpush: { notification: { actions: [{ action: "track", title: "Track" }] } },
    });
  });

  test("raw is laid on last", async () => {
    const { message: request } = await sent(stub, {
      provider: {
        android: { priority: "NORMAL" },
        raw: { android: { priority: "HIGH", newer: 1 } },
      },
    });

    expect(request.android).toMatchObject({ priority: "HIGH", newer: 1, ttl: "3600s" });
    expect(request).not.toHaveProperty("raw");
  });

  test("raw cannot send the push to somebody else", async () => {
    const { message: request } = await sent(stub, {
      provider: { raw: { token: "token:2", topic: "everybody", condition: "'a' in topics" } },
    });

    expect(request.token).toBe("token:1");
    expect(request).not.toHaveProperty("topic");
    expect(request).not.toHaveProperty("condition");
  });

  test.each([
    ["android_v2", { android_v2: { ttl: "60s" } }],
    ["raw.android_v2", { raw: { android_v2: { ttl: "60s" } } }],
  ])("%s takes the place of the adapter's android", async (_name, provider) => {
    const { message: request } = await sent(stub, { collapseKey: "k", provider });

    expect(request.android_v2).toEqual({ ttl: "60s" });
    expect(request).not.toHaveProperty("android");
  });

  test("a field named __proto__ changes no prototype", async () => {
    const raw = JSON.parse(
      '{"__proto__":{"polluted":true},"android":{"__proto__":{"polluted":true}}}',
    );

    await sent(stub, { provider: { raw } });

    expect(({} as { polluted?: unknown }).polluted).toBeUndefined();
  });
});
