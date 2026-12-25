/** Audiences, and groups as tags of OneSignal's users. */
import type { PushChange } from "relkit/notifications/provider";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import type { OneSignalAudience } from "../src/index.js";
import { adapter, context, message, USER, type Request } from "./fixture.js";
import { startOneSignalStub, type OneSignalStub, type StubAnswer } from "./onesignal-stub.js";

let stub: OneSignalStub;
beforeEach(async () => {
  stub = await startOneSignalStub();
});
afterEach(() => stub.stop());

const join: PushChange = { kind: "join", group: "staff", member: USER };
const leave: PushChange = { ...join, kind: "leave" };
const lastBody = () => stub.calls.at(-1)?.body as Request;

/** Sends to an audience of OneSignal's own. */
async function sendTo(audience: OneSignalAudience) {
  const provider = await adapter(stub);
  const target = { kind: "audience", audience: { provider: audience } } as const;
  return provider.send(message(), target, context());
}

describe("an audience", () => {
  test.each<OneSignalAudience>([
    { included_segments: ["Active Subscriptions"], excluded_segments: ["Staff"] },
    { filters: [{ field: "country", relation: "=", value: "EG" }] },
    { include_aliases: { external_id: ["a", "b"] } },
    { include_subscription_ids: ["9a5b2e4c-1f0d-4d0a-8f4e-0a8f0c3b7d11"] },
  ])("is sent as written: %j", async (audience) => {
    expect(await sendTo(audience)).toMatchObject({ status: "accepted" });
    expect(stub.calls).toHaveLength(1);
    expect(lastBody()).toMatchObject({ ...audience, target_channel: "push" });
    const ways = Object.keys(lastBody()).filter((field) => /^(?:include|filters)/u.test(field));
    expect(ways).toHaveLength(1);
  });

  test("with two ways of targeting at once reaches nobody", async () => {
    // @ts-expect-error OneSignal takes one way of targeting
    const both: OneSignalAudience = { included_segments: ["All"], filters: [] };

    expect(await sendTo(both)).toMatchObject({ status: "refused", scope: "message" });
    expect(stub.calls).toHaveLength(0);
  });

  test("cannot name another app or channel", async () => {
    await sendTo({ included_segments: ["All"], app_id: "another", target_channel: "sms" } as never);

    expect(lastBody()).toMatchObject({ app_id: stub.account.appId, target_channel: "push" });
  });
});

describe("a group", () => {
  test("is a tag under the prefix, set, sent to and removed", async () => {
    stub.users.set("user/1", { level: "3" });
    const provider = await adapter(stub);

    expect(await provider.sync!(join, context())).toEqual({ status: "accepted" });
    expect(stub.users.get("user/1")).toEqual({ level: "3", relkit_staff: "1" });
    expect(stub.calls.at(-1)).toMatchObject({
      method: "PATCH",
      path: `/apps/${stub.account.appId}/users/by/external_id/user%2F1`,
      authorization: `Key ${stub.account.apiKey}`,
      body: { properties: { tags: { relkit_staff: "1" } } },
    });

    await provider.send(message(), { kind: "audience", audience: { group: "staff" } }, context());
    expect(lastBody().filters).toEqual([
      { field: "tag", key: "relkit_staff", relation: "=", value: "1" },
    ]);

    expect(await provider.sync!(leave, context())).toEqual({ status: "accepted" });
    expect(stub.users.get("user/1")).toEqual({ level: "3" });
  });

  /** The tag a join sets. */
  const tagOf = async (group: string, groupPrefix?: string) => {
    const provider = await adapter(stub, groupPrefix === undefined ? {} : { groupPrefix });
    await provider.sync!({ ...join, group }, context());
    const { properties } = lastBody() as never as { properties: { tags: object } };
    return Object.keys(properties.tags)[0]!;
  };

  test("two names that differ in a character a tag may not hold have two tags", async () => {
    const dash = await tagOf("depot-cairo");
    const dot = await tagOf("depot.cairo");

    expect(dash).toMatch(/^relkit_depot_cairo_[0-9a-f]{32}$/u);
    expect(dot).toMatch(/^relkit_depot_cairo_[0-9a-f]{32}$/u);
    expect(new Set([dash, dot, await tagOf("depot_cairo")]).size).toBe(3);
    // The name another group's tag has.
    expect(await tagOf(dash, "")).not.toBe(dash);
  });

  // The first 32 bits of the hashes of both are the same, and so are their first 55 characters.
  test("two long names whose hashes start alike have two tags", async () => {
    const channel = "workspace-3f0c9a52-7b1e-4d86-9c35-e2a8d4f6b170-channel-";

    expect(await tagOf(`${channel}5983`)).not.toBe(await tagOf(`${channel}60602`));
  });

  test("a long name keeps its start and stays within 64 characters", async () => {
    const tag = await tagOf("d".repeat(100));

    expect(tag).toHaveLength(64);
    expect(tag).toMatch(/^relkit_d+_[0-9a-f]{32}$/u);
  });

  test("without a prefix the name is the tag, unless OneSignal keeps it for itself", async () => {
    expect(await tagOf("staff", "")).toBe("staff");
    expect(await tagOf("user", "")).toMatch(/^user_[0-9a-f]{32}$/u);
  });

  test("a user OneSignal does not know is created with the tag, a second later", async () => {
    const waits: number[] = [];
    const pause = async (milliseconds: number) => void waits.push(milliseconds);
    const provider = await adapter(stub, { pause });

    expect(await provider.sync!(join, context())).toEqual({ status: "accepted" });

    expect(stub.calls.map(({ method, path }) => [method, path.split("/users")[1]])).toEqual([
      ["PATCH", "/by/external_id/user%2F1"],
      ["POST", ""],
    ]);
    expect(lastBody()).toEqual({
      identity: { external_id: "user/1" },
      properties: { tags: { relkit_staff: "1" } },
    });
    expect(stub.users.get("user/1")).toEqual({ relkit_staff: "1" });
    expect(waits).toEqual([1_000]);
  });

  test.each([202, 409])("%i to that creation makes the join again", async (status) => {
    stub.answer(({ method }) => (method === "POST" ? { status, body: {} } : undefined));
    const provider = await adapter(stub);

    expect(await provider.sync!(join, context())).toMatchObject({
      status: "retry",
      retryAfterMs: 2_000,
    });
  });

  test("an abort during that second creates nobody", async () => {
    const stopped = new AbortController();
    const provider = await adapter(stub, {
      pause: async (_milliseconds, signal) => {
        stopped.abort(new Error("stopped"));
        signal.throwIfAborted();
      },
    });

    await expect(provider.sync!(join, context(stopped.signal))).rejects.toThrow("stopped");
    expect(stub.users.size).toBe(0);
  });

  test.each<[string, StubAnswer]>([
    ["400", { status: 400, body: { errors: [{ code: "user-9", title: "Too many tags" }] } }],
    ["409", { status: 409, body: { errors: [{ code: "Subscription Limit Exceeded" }] } }],
    ["403", { status: 403, body: { errors: ["Upgrade your plan to add tags"] } }],
  ])("a join refused at the cap on tags fails alone: %s", async (_name, answer) => {
    stub.answer(({ method }) => (method === "PATCH" ? answer : undefined));
    const provider = await adapter(stub);

    const refused = await provider.sync!(join, context());

    expect(refused).toMatchObject({ status: "refused", scope: "message" });
    expect(refused).toHaveProperty("reason", expect.stringContaining("plan of the app"));
    expect(await provider.send(message(), USER, context())).toMatchObject({ status: "accepted" });
  });

  test("a join refused for a reason OneSignal does not name tells of both limits", async () => {
    stub.answer(() => ({ status: 400, body: { errors: ["external_id is too long"] } }));

    expect(await (await adapter(stub)).sync!(join, context())).toEqual({
      status: "refused",
      scope: "message",
      reason:
        "OneSignal answered 400: the plan of the app caps the tags of a user, and a user ID has up to 128 characters",
    });
  });

  test("a leave of a user OneSignal does not know is accepted and creates nobody", async () => {
    const provider = await adapter(stub);

    expect(await provider.sync!(leave, context())).toEqual({ status: "accepted" });
    expect(stub.calls).toHaveLength(1);
  });
});
