/** The calls beside groups: `forget`, `cancel` and `identify`, and the token on the user endpoints. */
import { createPrivateKey } from "node:crypto";
import type { PushChange } from "relkit/notifications/provider";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { adapter, context, USER } from "./fixture.js";
import { pem, readToken } from "./identity-keys.js";
import { NOW, startOneSignalStub, WRONG_KEY, type OneSignalStub } from "./onesignal-stub.js";

let stub: OneSignalStub;
beforeEach(async () => {
  stub = await startOneSignalStub();
});
afterEach(() => stub.stop());

const join: PushChange = { kind: "join", group: "staff", member: USER };
const forget: PushChange = { kind: "forget", userId: "user/1" };
const schemes = () => stub.calls.map(({ authorization }) => authorization?.split(" ")[0]);

describe("forget", () => {
  test("deletes the user, and one that is gone already is accepted", async () => {
    stub.users.set("user/1", {});
    const provider = await adapter(stub);

    expect(await provider.sync!(forget, context())).toEqual({ status: "accepted" });
    expect(stub.calls[0]).toMatchObject({
      method: "DELETE",
      path: `/apps/${stub.account.appId}/users/by/external_id/user%2F1`,
      body: undefined,
    });
    expect(stub.users.has("user/1")).toBe(false);
    expect(await provider.sync!(forget, context())).toEqual({ status: "accepted" });
  });

  test("is made again after a conflict", async () => {
    stub.answer(() => ({ status: 409, body: {} }));

    expect(await (await adapter(stub)).sync!(forget, context())).toMatchObject({ status: "retry" });
  });
});

// A path part of dots alone would address another resource, such as every alias of the app.
test.each([".", ".."])("the user ID %j reaches no user endpoint", async (userId) => {
  const provider = await adapter(stub);
  const membership = { group: "staff", member: { kind: "user", userId } } as const;

  for (const change of [
    { kind: "forget", userId },
    { kind: "join", ...membership },
    { kind: "leave", ...membership },
  ] as const)
    expect(await provider.sync!(change, context())).toMatchObject({
      status: "refused",
      scope: "message",
    });
  expect(stub.calls).toHaveLength(0);
});

describe("cancel", () => {
  test("stops the message of the app with the app key", async () => {
    const provider = await adapter(stub, { identityKey: stub.account.identityKey });

    expect(await provider.cancel!("m-1", context())).toEqual({ status: "accepted" });
    expect(stub.calls).toEqual([
      expect.objectContaining({
        method: "DELETE",
        path: "/notifications/m-1",
        query: { app_id: stub.account.appId },
        authorization: `Key ${stub.account.apiKey}`,
      }),
    ]);
  });

  test.each([
    [400, "gone"],
    [404, "gone"],
    [409, "retry"],
    [429, "retry"],
    [503, "retry"],
  ])("%i is %s: a message that has left is no failure", async (status, expected) => {
    stub.answer(() => ({ status, body: { errors: ["Notification has already been sent"] } }));

    expect(await (await adapter(stub)).cancel!("m-1", context())).toMatchObject({
      status: expected,
    });
  });

  test("a wrong app key refuses the connection", async () => {
    stub.answer(() => WRONG_KEY);

    expect(await (await adapter(stub)).cancel!("m-1", context())).toMatchObject({
      status: "refused",
      scope: "connection",
    });
  });
});

describe("identify", () => {
  const claimsOf = async (identityKey: string) => {
    const provider = await adapter(stub, { identityKey });
    const { token, expiresAt } = await provider.identify!("user/1", context());
    return { claims: await readToken(token, stub.publicKey), expiresAt };
  };

  test("signs a token for the one user, good for ten minutes", async () => {
    const { claims, expiresAt } = await claimsOf(stub.account.identityKey);

    expect(claims).toEqual({
      iss: stub.account.appId,
      exp: NOW / 1_000 + 600,
      identity: { external_id: "user/1" },
    });
    expect(expiresAt).toEqual(new Date(NOW + 600_000));
    expect(stub.calls).toHaveLength(0);
  });

  test.each([
    ["\\n for its line ends", (key: string) => key.replaceAll("\n", "\\n")],
    ["quotes", (key: string) => `"${key.replaceAll("\n", "\\n")}"`],
    ["no line ends", (key: string) => key.replaceAll("\n", "")],
    ["Base64", (key: string) => btoa(key)],
    [
      "OpenSSL's older form",
      (key: string) =>
        pem("EC PRIVATE KEY", createPrivateKey(key).export({ format: "der", type: "sec1" })),
    ],
  ])("reads a key with %s", async (_name, written) => {
    const { claims } = await claimsOf(written(stub.account.identityKey));

    expect(claims?.identity).toEqual({ external_id: "user/1" });
  });

  test("a key that cannot be read is refused without being repeated", async () => {
    const identityKey = "synthetic-broken-key";

    const error: unknown = await adapter(stub, { identityKey }).catch((caught: unknown) => caught);

    expect(String(error)).toContain("OneSignal identityKey is not the private key");
    expect(String(error)).not.toContain(identityKey);
  });

  test("without a key it rejects", async () => {
    await expect((await adapter(stub)).identify!("user/1", context())).rejects.toThrow(
      "no identityKey",
    );
  });
});

describe("the user endpoints of an entry with an identity key", () => {
  test("take a token of that user while OneSignal checks identities", async () => {
    stub.checkIdentity(true);
    const provider = await adapter(stub, { identityKey: stub.account.identityKey });

    for (const change of [join, { ...join, kind: "leave" }, forget] as const)
      expect(await provider.sync!(change, context())).toEqual({ status: "accepted" });

    // The join of a user OneSignal does not know is two calls.
    expect(schemes()).toEqual(["Bearer", "Bearer", "Bearer", "Bearer"]);
    const token = stub.calls[0]!.authorization!.replace("Bearer ", "");
    expect(await readToken(token, stub.publicKey)).toMatchObject({
      identity: { external_id: "user/1" },
    });
  });

  test("take the app key once after they refused the token", async () => {
    stub.users.set("user/1", {});
    const provider = await adapter(stub, { identityKey: stub.account.identityKey });

    expect(await provider.sync!(join, context())).toEqual({ status: "accepted" });
    expect(schemes()).toEqual(["Bearer", "Key"]);
  });

  test.each([401, 403])("%i to both holds up that change alone", async (status) => {
    stub.answer(({ path }) => (path.includes("/users") ? { status, body: {} } : undefined));
    const provider = await adapter(stub, { identityKey: stub.account.identityKey });

    const result = await provider.sync!(join, context());

    expect(result).toMatchObject({ status: "retry", retryAfterMs: 10_000 });
    expect(result).toHaveProperty("reason", expect.stringContaining("the identity key"));
    expect(schemes()).toEqual(["Bearer", "Key"]);
  });
});
