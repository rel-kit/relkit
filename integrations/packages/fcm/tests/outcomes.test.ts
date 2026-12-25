/**
 * Each error code of FCM and the outcome it becomes. Only `UNREGISTERED` ends a device, so no wrong
 * key, project or permission can remove one.
 */
import type { PushResult } from "relkit/notifications/provider";
import { afterAll, beforeAll, expect, test } from "vitest";
import { failure, type FcmFailure } from "./answers.js";
import { NOW, startFcmStub, type FcmStub } from "./fcm-stub.js";
import { adapter, context, message, TOKEN } from "./fixture.js";

let stub: FcmStub;
beforeAll(async () => {
  stub = await startFcmStub();
});
afterAll(() => stub.stop());

async function outcome(answer: FcmFailure): Promise<PushResult> {
  stub.answer(() => failure(answer));
  const fcm = await adapter(stub);
  return fcm.send(message(), TOKEN, context());
}

test("UNREGISTERED is gone", async () => {
  expect(await outcome({ status: 404, canonical: "NOT_FOUND", code: "UNREGISTERED" })).toEqual({
    status: "gone",
    reason: "FCM answered 404 UNREGISTERED",
  });
});

test.each([
  [401, "UNAUTHENTICATED", undefined, "connection"],
  [403, "PERMISSION_DENIED", undefined, "connection"],
  [400, "INVALID_ARGUMENT", "INVALID_ARGUMENT", "message"],
  [400, "INVALID_ARGUMENT", undefined, "message"],
  [413, "", undefined, "message"],
  [400, "UNKNOWN", "UNSPECIFIED_ERROR", "message"],
] as const)("%i %s %s is refused for the %4$s", async (status, canonical, code, scope) => {
  const result = await outcome({ status, canonical, ...(code === undefined ? {} : { code }) });

  expect(result).toMatchObject({ status: "refused", scope });
  expect(result).toHaveProperty("reason", expect.stringContaining(`FCM answered ${status}`));
});

test.each([
  // At least a minute after a quota, as FCM asks, and ten seconds after any other failure.
  [429, "RESOURCE_EXHAUSTED", "QUOTA_EXCEEDED", undefined, 60_000],
  [429, "RESOURCE_EXHAUSTED", "QUOTA_EXCEEDED", "5", 60_000],
  [429, "RESOURCE_EXHAUSTED", "QUOTA_EXCEEDED", "120", 120_000],
  [503, "UNAVAILABLE", "UNAVAILABLE", undefined, 10_000],
  [503, "UNAVAILABLE", "UNAVAILABLE", "30", 30_000],
  [503, "UNAVAILABLE", "UNAVAILABLE", new Date(NOW + 45_000).toUTCString(), 45_000],
  [503, "UNAVAILABLE", "UNAVAILABLE", "soon", 10_000],
  [500, "INTERNAL", "INTERNAL", undefined, 10_000],
  [502, "", undefined, undefined, 10_000],
] as const)("%i %s %s with Retry-After %s", async (status, canonical, code, retryAfter, wait) => {
  expect(
    await outcome({
      status,
      canonical,
      ...(code === undefined ? {} : { code }),
      ...(retryAfter === undefined ? {} : { retryAfter }),
    }),
  ).toMatchObject({ status: "retry", retryAfterMs: wait });
});

// A user can register any installation ID, and a proxy can refuse the text of one user.
test.each([
  ["a 404 without FCM's code", failure({ status: 404, canonical: "NOT_FOUND" })],
  ["a 403 of a proxy", { status: 403, body: "<html>Blocked</html>" }],
  ["a 401 of a proxy", { status: 401, body: "<html>Sign in</html>" }],
  ["a 403 with JSON that is not Google's", { status: 403, body: { error: "blocked" } }],
  ["a 403 with another status", failure({ status: 403, canonical: "FAILED_PRECONDITION" })],
])("%s holds up its own push alone", async (_name, answer) => {
  stub.answer(() => answer);
  const fcm = await adapter(stub);

  expect(await fcm.send(message(), TOKEN, context())).toMatchObject({
    status: "retry",
    retryAfterMs: 10_000,
  });
});

// Any signed-in user can register a token of another project. Were it the connection that is refused,
// that one device would hold up the pushes of everyone.
test.each([
  [403, "PERMISSION_DENIED", "SENDER_ID_MISMATCH", "another Firebase project"],
  [401, "UNAUTHENTICATED", "THIRD_PARTY_AUTH_ERROR", "APNs key"],
  [403, "PERMISSION_DENIED", "THIRD_PARTY_PERMISSION_DENIED", "APNs key"],
] as const)("%i %s %s holds up its own device alone", async (status, canonical, code, advice) => {
  const result = await outcome({ status, canonical, code });

  expect(result).toMatchObject({ status: "retry", retryAfterMs: 10_000 });
  expect(result).toHaveProperty("reason", expect.stringContaining(advice));
});

test("the reason names the fields FCM refused and repeats none of its text", async () => {
  const result = await outcome({
    status: 400,
    canonical: "INVALID_ARGUMENT",
    code: "INVALID_ARGUMENT",
    message: "Invalid value token:1",
    fields: ["message.android.ttl", "a text, not a field"],
  });

  expect(result).toHaveProperty(
    "reason",
    "FCM answered 400 INVALID_ARGUMENT for message.android.ttl",
  );
});

test("a code that is not one of FCM's form is left out", async () => {
  const result = await outcome({ status: 400, canonical: "token:1", code: "no device token:1" });

  expect(result).toHaveProperty("reason", "FCM answered 400");
});

test.each([
  ["a page", "<html>Bad gateway</html>", 502, "retry"],
  ["nothing", "", 404, "retry"],
  ["a list", "[]", 400, "refused"],
])("an error with %s for a body", async (_name, body, status, expected) => {
  stub.answer(() => ({ status, body }));
  const fcm = await adapter(stub);

  expect(await fcm.send(message(), TOKEN, context())).toMatchObject({ status: expected });
});

test.each([
  ["the page of a captive portal", "<html>Sign in</html>"],
  ["an object without a name", {}],
])("a 200 with %s is not a push that was sent", async (_name, body) => {
  stub.answer(() => ({ status: 200, body }));
  const fcm = await adapter(stub);

  expect(await fcm.send(message(), TOKEN, context())).toMatchObject({
    status: "retry",
    retryAfterMs: 10_000,
  });
});
