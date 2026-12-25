/** Audiences and groups: topics, conditions, and one topic subscription call for each device. */
import type { PushChange } from "relkit/notifications/provider";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { fcm, fcmBehavior } from "../src/index.js";
import { failure, UNREGISTERED } from "./answers.js";
import { startFcmStub, type FcmStub } from "./fcm-stub.js";
import { adapter, context, FID, message, TOKEN } from "./fixture.js";

let stub: FcmStub;
beforeEach(async () => {
  stub = await startFcmStub();
});
afterEach(() => stub.stop());

const join: PushChange = { kind: "join", group: "depot-cairo", member: TOKEN };
const leave: PushChange = { ...join, kind: "leave" };
const lastMessage = () => (stub.requests.at(-1)?.body as { message: object }).message;

describe("an audience", () => {
  test.each([
    ["topic", { topic: "news" }],
    ["condition", { condition: "'news' in topics && 'ar' in topics" }],
  ])("of a %s is one message, as written", async (field, audience) => {
    const provider = await adapter(stub);

    const result = await provider.send(
      message(),
      { kind: "audience", audience: { provider: audience as { topic: string } } },
      context(),
    );

    expect(result).toMatchObject({ status: "accepted" });
    expect(stub.requests).toHaveLength(1);
    expect(lastMessage()).toMatchObject(audience);
    expect(Object.keys(lastMessage())).not.toContain(field === "topic" ? "condition" : "topic");
    expect(lastMessage()).not.toHaveProperty("token");
  });

  test.each([{ topic: "news", condition: "'staff' in topics" }, {}])(
    "with two ways of targeting or none reaches nobody: %j",
    async (audience) => {
      const provider = await adapter(stub);

      const result = await provider.send(
        message(),
        { kind: "audience", audience: { provider: audience as never } },
        context(),
      );

      expect(result).toMatchObject({ status: "refused", scope: "message" });
      expect(stub.requests).toHaveLength(0);
    },
  );

  test("may have 1,500 bytes, as FCM takes 2,048 for a topic with the adapter's fields", () => {
    expect(fcmBehavior.audiences).toEqual({ maxBytes: 1_500 });
    expect(fcm().behavior.value).toEqual(fcmBehavior);
  });
});

describe("a group", () => {
  test("is a topic under the prefix, for a member and for a send", async () => {
    const provider = await adapter(stub);

    expect(await provider.sync!(join, context())).toEqual({ status: "accepted" });
    await provider.send(
      message(),
      { kind: "audience", audience: { group: "depot-cairo" } },
      context(),
    );

    expect(stub.requests[0]).toMatchObject({
      method: "POST",
      path: "/v1/projects/shop-test/registrations/token%3A1/topicSubscriptions",
      query: { topicName: "relkit_depot-cairo" },
      body: {},
    });
    expect(lastMessage()).toHaveProperty("topic", "relkit_depot-cairo");
  });

  test.each([
    ["staging_", "staging_depot-cairo"],
    ["", "depot-cairo"],
  ])("with the prefix %j is the topic %s", async (groupPrefix, topic) => {
    const provider = await adapter(stub, { groupPrefix });

    await provider.sync!(join, context());
    await provider.send(
      message(),
      { kind: "audience", audience: { group: "depot-cairo" } },
      context(),
    );

    expect(stub.requests[0]?.query.topicName).toBe(topic);
    expect(lastMessage()).toHaveProperty("topic", topic);
  });

  test("takes an installation ID as well as a token", async () => {
    const provider = await adapter(stub);

    await provider.sync!({ ...join, member: FID }, context());

    expect(stub.requests[0]?.path).toBe(
      "/v1/projects/shop-test/registrations/fid-1/topicSubscriptions",
    );
  });

  // As a part of the path these would address the device itself, or its list of topics.
  test.each([
    ["", ".."],
    ["", "."],
    [".", "."],
  ])("with the prefix %j refuses the name %j", async (groupPrefix, group) => {
    const provider = await adapter(stub, { groupPrefix });

    for (const change of [join, leave])
      expect(await provider.sync!({ ...change, group }, context())).toMatchObject({
        status: "refused",
        scope: "message",
      });
    expect(stub.requests).toHaveLength(0);
  });

  test("refuses a device whose address is .., which a user can register", async () => {
    const provider = await adapter(stub);
    const member = { ...TOKEN, address: { kind: "token", token: ".." } } as const;

    expect(await provider.sync!({ ...leave, member }, context())).toMatchObject({
      status: "refused",
      scope: "message",
    });
    expect(stub.requests).toHaveLength(0);
  });

  test("409 to a join is accepted, for the device is subscribed", async () => {
    const provider = await adapter(stub);

    await provider.sync!(join, context());

    expect(await provider.sync!(join, context())).toEqual({ status: "accepted" });
  });

  test("a leave allows a subscription that is not there", async () => {
    const provider = await adapter(stub);

    expect(await provider.sync!(leave, context())).toEqual({ status: "accepted" });
    expect(stub.requests).toEqual([
      expect.objectContaining({
        method: "DELETE",
        path: "/v1/projects/shop-test/registrations/token%3A1/topicSubscriptions/relkit_depot-cairo",
        query: { allowMissing: "true" },
        body: undefined,
      }),
    ]);
  });

  test("UNREGISTERED is gone, and a 404 without the code keeps the device", async () => {
    const provider = await adapter(stub);

    stub.answer(() => failure(UNREGISTERED));
    expect(await provider.sync!(join, context())).toMatchObject({ status: "gone" });

    stub.answer(() => failure({ status: 404, canonical: "NOT_FOUND" }));
    for (const change of [join, leave])
      expect(await provider.sync!(change, context())).toMatchObject({
        status: "refused",
        scope: "message",
      });
  });

  test("a missing permission names the role and leaves the connection running", async () => {
    const provider = await adapter(stub);
    stub.answer(({ path }) =>
      path.includes("topicSubscriptions")
        ? failure({ status: 403, canonical: "PERMISSION_DENIED" })
        : { status: 200, body: { name: "projects/shop-test/messages/1" } },
    );

    const refused = await provider.sync!(join, context());

    expect(refused).toMatchObject({ status: "refused", scope: "message" });
    expect(refused).toHaveProperty(
      "reason",
      expect.stringContaining("roles/firebasecloudmessaging.admin"),
    );
    expect(await provider.send(message(), TOKEN, context())).toMatchObject({ status: "accepted" });
  });

  test.each([join, leave])("a page of a proxy settles no $kind", async (change) => {
    const provider = await adapter(stub);

    for (const status of [200, 401, 403, 404]) {
      stub.answer(() => ({ status, body: "<html>Blocked</html>" }));
      expect(await provider.sync!(change, context())).toMatchObject({ status: "retry" });
    }
  });

  test("a change it does not declare reaches no provider", async () => {
    const provider = await adapter(stub);

    expect(await provider.sync!({ kind: "forget", userId: "user_1" }, context())).toMatchObject({
      status: "refused",
      scope: "message",
    });
    expect(stub.requests).toHaveLength(0);
  });
});
