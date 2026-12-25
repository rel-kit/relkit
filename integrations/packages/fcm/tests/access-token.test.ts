/** The access token: what is signed, how long it is kept, and who waits for a new one. */
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { createFcmProvider } from "../src/runtime/index.js";
import { failure, UNAUTHENTICATED } from "./answers.js";
import { NOW, startFcmStub, type FcmStub } from "./fcm-stub.js";
import { adapter, context, message, TOKEN } from "./fixture.js";

let stub: FcmStub;
let now: number;
beforeEach(async () => {
  stub = await startFcmStub();
  now = NOW;
});
afterEach(() => stub.stop());

const provider = () => adapter(stub, { now: () => now });

test("the assertion is signed with RS256 for the messaging scope, for an hour at most", async () => {
  const fcm = await provider();

  await fcm.send(message(), TOKEN, context());

  // The stub answers only an assertion that the key of the account signed.
  expect(stub.tokenRequests).toEqual([
    {
      header: { alg: "RS256", typ: "JWT" },
      iss: stub.account.clientEmail,
      scope: "https://www.googleapis.com/auth/firebase.messaging",
      aud: "https://oauth2.googleapis.com/token",
      iat: NOW / 1_000,
      exp: NOW / 1_000 + 3_600,
    },
  ]);
});

test("ten pushes at once make one token request", async () => {
  const fcm = await provider();

  const results = await Promise.all(
    Array.from({ length: 10 }, () => fcm.send(message(), TOKEN, context())),
  );

  expect(results.map((result) => result.status)).toEqual(Array(10).fill("accepted"));
  expect(stub.tokenRequests).toHaveLength(1);
  expect(stub.requests).toHaveLength(10);
});

test("a new token is asked for five minutes before the kept one ends", async () => {
  const fcm = await provider();
  await fcm.send(message(), TOKEN, context());

  now = NOW + 3_299_000;
  await fcm.send(message(), TOKEN, context());
  expect(stub.tokenRequests).toHaveLength(1);

  // The push that finds it near its end leaves with it, and a later one with the new one.
  now = NOW + 3_300_000;
  await fcm.send(message(), TOKEN, context());
  await vi.waitFor(async () => {
    await fcm.send(message(), TOKEN, context());
    expect(stub.requests.at(-1)?.authorization).toBe("Bearer access-token-2");
  });
  expect(stub.tokenRequests).toHaveLength(2);
  expect(stub.requests.slice(0, 3).map((request) => request.authorization)).toEqual([
    "Bearer access-token-1",
    "Bearer access-token-1",
    "Bearer access-token-1",
  ]);
});

test("a refresh that failed is not kept", async () => {
  const fcm = await provider();
  stub.answerToken(() => ({ status: 503, headers: { "retry-after": "20" } }));

  expect(await fcm.send(message(), TOKEN, context())).toEqual({
    status: "retry",
    reason: "Google answered 503 to the request for an access token",
    retryAfterMs: 20_000,
  });
  expect(stub.requests).toHaveLength(0);

  stub.answerToken();
  expect(await fcm.send(message(), TOKEN, context())).toMatchObject({ status: "accepted" });
});

test("a token is used until it ends while a new one cannot be had", async () => {
  const fcm = await provider();
  await fcm.send(message(), TOKEN, context());
  stub.answerToken(() => ({ status: 503 }));

  now = NOW + 3_599_000;
  expect(await fcm.send(message(), TOKEN, context())).toMatchObject({ status: "accepted" });
  expect(stub.requests.at(-1)?.authorization).toBe("Bearer access-token-1");

  now = NOW + 3_600_000;
  expect(await fcm.send(message(), TOKEN, context())).toMatchObject({ status: "retry" });
  expect(stub.requests).toHaveLength(2);
});

test("no push waits for a new token while the kept one is good", async () => {
  const asked: AbortSignal[] = [];
  const silentForTokens = ((input: string, init?: RequestInit) => {
    if (asked.length === 0 && stub.tokenRequests.length === 0) return stub.fetch(input, init);
    if (!input.includes("oauth2")) return stub.fetch(input, init);
    asked.push(init!.signal!);
    return new Promise((_resolve, reject) => {
      init!.signal!.addEventListener("abort", () => reject(init!.signal!.reason));
    });
  }) as typeof globalThis.fetch;
  const fcm = await adapter(stub, { now: () => now, fetch: silentForTokens, timeout: 200 });
  await fcm.send(message(), TOKEN, context());

  now = NOW + 3_400_000;
  const results = await Promise.all(
    [1, 2, 3].map(() => fcm.send(message(), TOKEN, context(AbortSignal.timeout(100)))),
  );
  expect(results.map(({ status }) => status)).toEqual(["accepted", "accepted", "accepted"]);
  await vi.waitFor(() => expect(asked.map(({ aborted }) => aborted)).toEqual([true]));
});

test("a token that Google no longer takes is not used when no new one can be had", async () => {
  const fcm = await provider();
  await fcm.send(message(), TOKEN, context());
  stub.answer(() => failure(UNAUTHENTICATED));
  stub.answerToken(() => ({ status: 503 }));

  expect(await fcm.send(message(), TOKEN, context())).toMatchObject({ status: "retry" });
  expect(stub.requests).toHaveLength(2);
});

test("an abort of one caller leaves the refresh to the others", async () => {
  const fcm = await provider();
  const asked = Promise.withResolvers<void>();
  const release = Promise.withResolvers<void>();
  stub.answerToken(async () => {
    asked.resolve();
    await release.promise;
    return { status: 200, body: { access_token: "late", expires_in: 3_600 } };
  });
  const controller = new AbortController();
  const first = fcm.send(message(), TOKEN, context(controller.signal));
  const second = fcm.send(message(), TOKEN, context());
  await asked.promise;

  controller.abort(new Error("stopped"));

  await expect(first).rejects.toThrow("stopped");
  release.resolve();
  expect(await second).toMatchObject({ status: "accepted" });
  expect(stub.tokenRequests).toHaveLength(1);
  expect(stub.requests.map((request) => request.authorization)).toEqual(["Bearer late"]);
});

test.each([
  [400, "invalid_grant"],
  [401, "invalid_client"],
  [403, "access_denied"],
])("a token exchange refused with %i %s is refused for the connection", async (status, error) => {
  const fcm = await provider();
  stub.answerToken(() => ({
    status,
    body: { error, error_description: `Bad key of ${stub.account.clientEmail}` },
  }));

  expect(await fcm.send(message(), TOKEN, context())).toEqual({
    status: "refused",
    scope: "connection",
    reason: `Google refused the service account: ${status} ${error}`,
  });
});

test("an answer without a token is tried again", async () => {
  const fcm = await provider();
  stub.answerToken(() => ({ status: 200, body: "<html>" }));

  expect(await fcm.send(message(), TOKEN, context())).toMatchObject({ status: "retry" });
});

describe("a token that Google no longer takes", () => {
  test("is replaced once, within the same call", async () => {
    const fcm = await provider();
    stub.answer(({ authorization }) =>
      authorization === "Bearer access-token-1"
        ? failure(UNAUTHENTICATED)
        : { status: 200, body: { name: "projects/shop-test/messages/1" } },
    );

    expect(await fcm.send(message(), TOKEN, context())).toMatchObject({ status: "accepted" });
    expect(stub.tokenRequests).toHaveLength(2);
  });

  test("is replaced once for all calls that met it", async () => {
    const fcm = await provider();
    stub.answer(({ authorization }) =>
      authorization === "Bearer access-token-1"
        ? failure(UNAUTHENTICATED)
        : { status: 200, body: { name: "projects/shop-test/messages/1" } },
    );

    await Promise.all(Array.from({ length: 10 }, () => fcm.send(message(), TOKEN, context())));

    expect(stub.tokenRequests).toHaveLength(2);
  });

  test("is refused for the connection when the next one is not taken either", async () => {
    const fcm = await provider();
    stub.answer(() => failure(UNAUTHENTICATED));

    expect(await fcm.send(message(), TOKEN, context())).toMatchObject({
      status: "refused",
      scope: "connection",
    });
    expect(stub.requests).toHaveLength(2);
  });
});

describe("the private key", () => {
  test.each([
    ["with \\n in it", (key: string) => key.replaceAll("\n", "\\n")],
    ["in quotes", (key: string) => `"${key.replaceAll("\n", "\\n")}"`],
    ["with Windows line ends", (key: string) => key.replaceAll("\n", "\r\n")],
  ])("works %s", async (_name, write) => {
    const fcm = await adapter(stub, { privateKey: write(stub.account.privateKey) });

    expect(await fcm.send(message(), TOKEN, context())).toMatchObject({ status: "accepted" });
  });

  test.each([
    ["is not PEM", "not-a-key"],
    ["is cut short", "cut"],
    ["is of another kind", "label"],
  ])("that %s fails when the adapter is created, without the value", async (_name, broken) => {
    const { privateKey } = stub.account;
    const values: Readonly<Record<string, string>> = {
      "not-a-key": "not-a-key",
      cut: `${privateKey.slice(0, 200)}\n-----END PRIVATE KEY-----`,
      label: privateKey.replaceAll("PRIVATE KEY", "RSA PRIVATE KEY"),
    };
    const value = values[broken] ?? "";

    const error: unknown = await createFcmProvider({ ...stub.account, privateKey: value }).catch(
      (caught: unknown) => caught,
    );

    expect(error).toBeInstanceOf(TypeError);
    expect(String(error)).toContain("private_key of a service account");
    expect(String(error)).not.toContain(value.slice(0, 40));
    expect(error).not.toHaveProperty("cause");
  });
});

test("a call without an answer ends after the timeout and is tried again", async () => {
  vi.useFakeTimers();
  try {
    const asked = Promise.withResolvers<void>();
    const silent = ((_input: string, init?: RequestInit) =>
      new Promise((_resolve, reject) => {
        asked.resolve();
        init?.signal?.addEventListener("abort", () => reject(init.signal?.reason));
      })) as typeof globalThis.fetch;
    const fcm = await adapter(stub, { fetch: silent, timeout: 5_000 });

    const result = fcm.send(message(), TOKEN, context());
    // The timer starts with the request, which waits for the signature.
    await asked.promise;
    await vi.advanceTimersByTimeAsync(5_000);

    expect(await result).toEqual({
      status: "retry",
      reason: "Google gave no answer to the request for an access token",
    });
    expect(vi.getTimerCount()).toBe(0);
  } finally {
    vi.useRealTimers();
  }
});
