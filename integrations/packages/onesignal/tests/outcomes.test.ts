/**
 * Each answer to a message and the outcome it becomes. Only an answer that no message and no user
 * can cause refuses the connection, for that holds up the pushes of everybody.
 */
import { afterAll, beforeAll, expect, test } from "vitest";
import { adapter, context, message, outcome, USER } from "./fixture.js";
import {
  NOW,
  startOneSignalStub,
  WRONG_KEY,
  type OneSignalStub,
  type StubAnswer,
} from "./onesignal-stub.js";

let stub: OneSignalStub;
beforeAll(async () => {
  stub = await startOneSignalStub();
});
afterAll(() => stub.stop());

const errors = (...texts: readonly string[]) => ({ errors: texts });

test.each([
  ["an empty id", { id: "", errors: ["All included players are not subscribed"] }],
  ["no id", { errors: { invalid_aliases: { external_id: ["user/1"] } } }],
])("200 with %s is gone: nobody of the user is subscribed", async (_name, body) => {
  expect(await outcome(stub, { status: 200, body })).toEqual({
    status: "gone",
    reason: "OneSignal has no subscribed device for this receiver",
  });
});

test("200 with an id and errors beside it is accepted", async () => {
  const body = { id: "m-1", errors: { invalid_aliases: { external_id: ["user_2"] } } };

  expect(await outcome(stub, { status: 200, body })).toEqual({ status: "accepted", id: "m-1" });
});

test("200 with a page is tried again, which the idempotency key makes safe", async () => {
  expect(await outcome(stub, { status: 200, body: "<html>" })).toMatchObject({
    status: "retry",
    retryAfterMs: 10_000,
  });
});

test.each([
  [429, "120", 120_000],
  [429, "1", 10_000],
  [429, undefined, 10_000],
  [503, new Date(NOW + 45_000).toUTCString(), 45_000],
  [500, undefined, 10_000],
  [408, undefined, 10_000],
  [409, undefined, 10_000],
] as const)("%i with Retry-After %s waits", async (status, retryAfter, retryAfterMs) => {
  const headers = retryAfter === undefined ? {} : { "retry-after": retryAfter };

  expect(
    await outcome(stub, { status, body: errors("API rate limit exceeded"), headers }),
  ).toMatchObject({ status: "retry", retryAfterMs });
});

test("a body that is not JSON is read by its status", async () => {
  expect(await outcome(stub, { status: 502, body: "<html>Bad gateway</html>" })).toEqual({
    status: "retry",
    reason: "OneSignal answered 502",
    retryAfterMs: 10_000,
  });
  expect(await outcome(stub, { status: 400, body: "" })).toMatchObject({
    status: "refused",
    scope: "message",
  });
});

test.each([
  ["400", { status: 400, body: errors("Message Notifications must have English content") }],
  ["404", { status: 404, body: errors("Not found") }],
  // Its field can be a notification's own: the pushes without it still leave.
  [
    "403 about the plan",
    {
      status: 403,
      body: errors("This API is not available for applications on your plan."),
    },
  ],
] satisfies readonly (readonly [string, StubAnswer])[])(
  "%s refuses the message",
  async (_, answer) => {
    expect(await outcome(stub, answer)).toMatchObject({ status: "refused", scope: "message" });
  },
);

test.each([
  ["401", { status: 401, body: errors("Unauthorized") }],
  ["401 with nothing", { status: 401, body: "" }],
  ["403 with a reference, which only the check of a key gives", WRONG_KEY],
  ["403 about the key", { status: 403, body: errors("Access denied. Check your API key.") }],
] satisfies readonly (readonly [string, StubAnswer])[])(
  "%s refuses the connection",
  async (_, answer) => {
    const result = await outcome(stub, answer);

    expect(result).toMatchObject({ status: "refused", scope: "connection" });
    expect(result).toHaveProperty("reason", expect.stringContaining("check the app ID"));
  },
);

test.each([
  ["a page of a proxy", { status: 403, body: "<html>Blocked</html>" }],
  ["a text that names no key", { status: 403, body: errors("Forbidden") }],
] satisfies readonly (readonly [string, StubAnswer])[])(
  "403 with %s holds up its own message alone",
  async (_, answer) => {
    expect(await outcome(stub, answer)).toMatchObject({ status: "retry" });
  },
);

test("the reason names a code and our fields, and repeats none of OneSignal's text", async () => {
  const text = 'Invalid url "Parcel 27 left" for user/1; ttl must be a number';
  const result = await outcome(stub, {
    status: 400,
    body: { errors: [{ code: "message-4", title: text }, text] },
  });

  expect(result).toHaveProperty("reason", "OneSignal answered 400 message-4 about ttl");
});

test("no answer is tried again, and an abort rejects", async () => {
  const provider = await adapter(stub);
  stub.drop(true);
  expect(await provider.send(message(), USER, context())).toEqual({
    status: "retry",
    reason: "OneSignal gave no answer",
  });
  stub.drop(false);

  const stopped = new AbortController();
  stub.answer(() => {
    stopped.abort(new Error("stopped"));
    return undefined;
  });
  await expect(provider.send(message(), USER, context(stopped.signal))).rejects.toThrow("stopped");
});

test("a call that takes longer than the timeout is given up", async () => {
  const provider = await adapter(stub, {
    timeout: 5,
    fetch: ((_input: string, init?: RequestInit) =>
      new Promise((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => reject(new Error("aborted")));
      })) as typeof globalThis.fetch,
  });

  expect(await provider.send(message(), USER, context())).toMatchObject({ status: "retry" });
});
