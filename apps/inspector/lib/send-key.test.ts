import { expect, test } from "bun:test";
import { InspectorApiError } from "./api-types";
import { createSendKey, mayHaveArrived, ranOutOfTime } from "./send-key";

const lost = new InspectorApiError("lost", "RELKIT_INSPECTOR_DISCONNECTED", undefined, "network");
const refused = new InspectorApiError("no", "RELKIT_X", 409, "http", { error: "RELKIT_X" });

test("only a send without an answer from the application may have arrived", () => {
  const proxy = new InspectorApiError("HTTP_503", "HTTP_503", 503);
  const unreadable = new InspectorApiError("bad", "RELKIT_INVALID", 200, "protocol");
  const failed = new InspectorApiError("x", "RELKIT_X", 500, "http", { error: "RELKIT_X" });
  const denied = new InspectorApiError("HTTP_403", "HTTP_403", 403);
  expect([lost, proxy, unreadable].map(mayHaveArrived)).toEqual([true, true, true]);
  expect([refused, failed, denied].map(mayHaveArrived)).toEqual([false, false, false]);
});

test("a send that may have arrived keeps its key while it is the same send", () => {
  const key = createSendKey();
  const first = key.of({ input: { a: 1 }, userId: "user_1" });
  key.settle(lost);
  expect(key.of({ input: { a: 1 }, userId: "user_1" })).toBe(first);
  expect(key.of({ input: { a: 2 }, userId: "user_1" })).not.toBe(first);
});

test("a send that was answered ends its key, whether it was sent or refused", () => {
  const key = createSendKey();
  const send = { input: {}, userId: "user_1" };
  const first = key.of(send);
  key.settle();
  const second = key.of(send);
  expect(second).not.toBe(first);
  key.settle(refused);
  expect(key.of(send)).not.toBe(second);
});

test("a refusal does not end a key while an earlier try is in doubt", () => {
  const key = createSendKey();
  const send = { input: {}, userId: "user_1" };
  const first = key.of(send);
  key.settle(lost);
  expect(key.of(send)).toBe(first);
  key.settle(refused);
  expect(key.of(send)).toBe(first);
  key.settle();
  expect(key.of(send)).not.toBe(first);
});

test("the doubt about one send does not reach the next one", () => {
  const key = createSendKey();
  key.of({ userId: "user_1" });
  key.settle(lost);
  const second = key.of({ userId: "user_2" });
  key.settle(refused);
  expect(key.of({ userId: "user_2" })).not.toBe(second);
});

test("only a refusal with the application's timeout ran out of time", () => {
  const cause = { status: 504, code: "timeout" };
  const late = new InspectorApiError("x", "RELKIT_X", 409, "http", { error: "RELKIT_X", cause });
  expect([late, refused, lost, undefined].map(ranOutOfTime)).toEqual([true, false, false, false]);
});
