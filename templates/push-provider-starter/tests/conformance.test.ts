/**
 * Runs the shared push conformance suite against the starter adapter: the same cases every
 * first-party push adapter runs, one test per case. The service answers what a case asks for, and
 * the test reads each call back into the suite's words.
 */
import { describe, expect, test } from "bun:test";
import { runConformance } from "@relkit/testing/conformance";
import {
  createPushConformanceHarness,
  type PushProviderAnswer,
  type ReceivedPushCall,
} from "@relkit/testing/push-conformance";
import { httpService } from "../src/http.js";
import { starterPush, starterPushBehavior } from "../src/index.js";
import { createStarterPushProvider, runtimeIntegration } from "../src/runtime.js";
import type { StarterAnswer, StarterCall, StarterService } from "../src/service.js";

const calls: StarterCall[] = [];
let answer: PushProviderAnswer = { kind: "accepted" };

/** The service, answering the way the current case asks. */
const service: StarterService = async (call, signal) => {
  signal.throwIfAborted();
  calls.push(call);
  if (answer.kind === "unreachable") throw new TypeError(`fetch failed: ${JSON.stringify(call)}`);
  if (answer.kind === "silent") return untilAborted(signal);
  if (answer.kind === "busy") return { status: 429, retryAfterMs: answer.retryAfterMs };
  return ANSWERS[answer.kind](calls.length);
};

/** A request that gets no answer, as `fetch` ends it. */
const untilAborted = (signal: AbortSignal) =>
  new Promise<never>((_resolve, reject) => {
    signal.addEventListener("abort", () => reject(signal.reason), { once: true });
  });

const ANSWERS = {
  accepted: (call) => ({ status: 200, id: `m-${call}` }),
  gone: () => ({ status: 410 }),
  messageRefused: () => ({ status: 400 }),
  connectionRefused: () => ({ status: 401 }),
} satisfies Record<string, (call: number) => StarterAnswer>;

/** One call of the service as the suite compares it. */
function received({ method, path, body }: StarterCall, index: number): ReceivedPushCall {
  const [, , topic = "", , token = ""] = path.split("/").map(decodeURIComponent);
  if (body === undefined)
    return { kind: method === "PUT" ? "join" : "leave", group: topic, member: token };
  const { to, topic: audience, image, collapse_key, ttl, idempotency_key, ...text } = body;
  return {
    ...text,
    kind: "send",
    to: to ?? audience,
    id: `m-${index + 1}`,
    ttlSeconds: ttl,
    idempotencyKey: idempotency_key,
    ...(image === undefined ? {} : { imageUrl: image }),
    ...(collapse_key === undefined ? {} : { collapseKey: collapse_key }),
  } as ReceivedPushCall;
}

// #region harness
const harness = createPushConformanceHarness({
  create: () => createStarterPushProvider({ service }),
  behavior: starterPushBehavior,
  answer: (next) => {
    answer = next;
  },
  received: () => calls.map(received),
  // Name every key the adapter is created with; the suite looks for them in reasons and logs.
  secrets: [],
  audience: { value: { topic: "news" }, to: "news" },
});

describe("starter push conformance", () => {
  for (const item of harness.cases) test(item.description, () => harness.run(item.id));
  test("only the cases of what it does not declare are left out", async () => {
    const report = await runConformance(harness);
    expect(report.results.filter(({ outcome }) => outcome === "fail")).toEqual([]);
    expect(report.results.filter(({ outcome }) => outcome === "skip").map(({ id }) => id)).toEqual([
      "device-fid",
      "user",
      "languages",
      "forget",
      "cancel",
      "identify",
    ]);
  });
});
// #endregion harness

test("the descriptor and the runtime registration name the same adapter", () => {
  const descriptor = starterPush({ appUrl: "https://shop.example" });
  const registration = runtimeIntegration.registrations[0]!;
  expect(descriptor.adapterId).toBe(registration.adapterId);
  expect(descriptor.integration.integrationId).toBe(runtimeIntegration.integrationId);
  expect(descriptor.behavior.value).toEqual(starterPushBehavior);
  expect(() => starterPush({ appUrl: "/orders" })).toThrow("must be an address");
});

test("a notification's own fields are laid over the request, but not over its receiver", async () => {
  answer = { kind: "accepted" };
  await createStarterPushProvider({ service }).send(
    {
      id: "dlv_1",
      title: "Shipped",
      data: {},
      notification: "orders.shipped",
      urgency: "active",
      ttlSeconds: 60,
      provider: { sound: "bell", to: "another" } as { readonly sound: string },
    },
    { kind: "device", address: { kind: "token", token: "token-1" }, platform: "web" },
    { signal: new AbortController().signal, entry: "default", idempotencyKey: "dlv_1" },
  );
  expect(calls.at(-1)?.body).toMatchObject({ sound: "bell", to: "token-1" });
});

test("a group or a token of dots alone makes no request, for it would address another", async () => {
  const { sync } = createStarterPushProvider({ service, groupPrefix: "" });
  const context = { signal: new AbortController().signal, entry: "default", idempotencyKey: "1" };
  const before = calls.length;

  for (const [group, token] of [
    ["..", "token-1"],
    ["staff", ".."],
  ] as const) {
    const member = { kind: "device", address: { kind: "token", token }, platform: "web" } as const;
    expect(await sync!({ kind: "leave", group, member }, context)).toMatchObject({
      status: "refused",
      scope: "message",
    });
  }
  expect(calls).toHaveLength(before);
});

test("a send to a kind of address it does not declare rejects, and does not throw", async () => {
  const adapter = createStarterPushProvider({ service });
  const sent = adapter.send(
    {
      id: "dlv_1",
      title: "Shipped",
      data: {},
      notification: "orders.shipped",
      urgency: "active",
      ttlSeconds: 60,
    },
    { kind: "device", address: { kind: "fid", fid: "fid-1" }, platform: "web" },
    { signal: new AbortController().signal, entry: "default", idempotencyKey: "dlv_1" },
  );

  await expect(sent).rejects.toThrow("The starter reaches devices by their token");
});

test("the service over fetch reads the ID and the time to wait, and drops the text", async () => {
  const requests: Request[] = [];
  const over = (response: Response) =>
    httpService({
      baseUrl: "https://push.example/v1",
      headers: { authorization: "Bearer key" },
      fetch: (async (url: string, init: RequestInit) => {
        requests.push(new Request(url, init));
        return response;
      }) as typeof fetch,
    });
  const call: StarterCall = { method: "POST", path: "/messages", body: { title: "Shipped" } };
  const { signal } = new AbortController();

  expect(await over(Response.json({ id: "m-1" }))(call, signal)).toEqual({
    status: 200,
    id: "m-1",
  });
  expect(
    await over(
      new Response("Slow down, token-1", { status: 429, headers: { "retry-after": "5" } }),
    )(call, signal),
  ).toEqual({ status: 429, retryAfterMs: 5_000 });
  const date = new Date(Date.now() + 60_000).toUTCString();
  const { retryAfterMs = 0 } = await over(
    new Response("", { status: 503, headers: { "retry-after": date } }),
  )(call, signal);
  // A date has whole seconds, and the clock moves on.
  expect(retryAfterMs).toBeGreaterThan(55_000);
  expect(retryAfterMs).toBeLessThanOrEqual(60_000);
  expect(
    await over(new Response("", { status: 503, headers: { "retry-after": "soon" } }))(call, signal),
  ).toEqual({ status: 503 });
  expect(requests[0]?.url).toBe("https://push.example/v1/messages");
  expect(requests[0]?.headers.get("authorization")).toBe("Bearer key");
});
