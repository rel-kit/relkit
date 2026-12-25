/** The push conformance suite of `@relkit/testing` over `@relkit/fcm` and a stub of Google's API. */
import { assertConformance, runConformance } from "@relkit/testing/conformance";
import {
  createPushConformanceHarness,
  type PushProviderAnswer,
  type ReceivedPushCall,
} from "@relkit/testing/push-conformance";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { fcmBehavior } from "../src/index.js";
import {
  failure,
  INVALID_ARGUMENT,
  QUOTA_EXCEEDED,
  UNAUTHENTICATED,
  UNREGISTERED,
} from "./answers.js";
import { NOW, startFcmStub, type FcmRequest, type FcmStub } from "./fcm-stub.js";
import { adapter } from "./fixture.js";

let stub: FcmStub;
beforeAll(async () => {
  stub = await startFcmStub();
});
afterAll(() => stub.stop());

/** Every refusal repeats the request, the worst case for what an adapter passes on. */
function play(answer: PushProviderAnswer): void {
  stub.drop(answer.kind === "unreachable");
  const failures = {
    gone: UNREGISTERED,
    messageRefused: INVALID_ARGUMENT,
    connectionRefused: UNAUTHENTICATED,
    busy: {
      ...QUOTA_EXCEEDED,
      ...(answer.kind === "busy" ? { retryAfter: String(answer.retryAfterMs / 1_000) } : {}),
    },
  } as const;
  if (answer.kind === "accepted" || answer.kind === "unreachable") return stub.answer();
  if (answer.kind === "silent") return stub.answer(() => new Promise(() => {}));
  const chosen = failures[answer.kind];
  stub.answer((request) => failure({ ...chosen, message: JSON.stringify(request) }));
}

/** Reads a request of the FCM API back into what the suite compares. */
function received({ method, path, query, body }: FcmRequest, index: number): ReceivedPushCall {
  const registration = /\/registrations\/([^/]+)\/topicSubscriptions(?:\/(.+))?$/u.exec(path);
  if (registration !== null)
    return {
      kind: method === "POST" ? "join" : "leave",
      group: query.topicName ?? decodeURIComponent(registration[2] ?? ""),
      member: decodeURIComponent(registration[1] ?? ""),
    };
  const { token, fid, topic, notification, data, android } = (
    body as never as { readonly message: Sent }
  ).message;
  const { url, ...values } = data ?? {};
  return {
    kind: "send",
    to: token ?? fid ?? topic ?? "",
    id: `projects/${stub.account.projectId}/messages/${index + 1}`,
    title: notification.title,
    data: values,
    ttlSeconds: Number.parseInt(android.ttl, 10),
    ...(notification.body === undefined ? {} : { body: notification.body }),
    ...(notification.image === undefined ? {} : { imageUrl: notification.image }),
    ...(url === undefined ? {} : { url }),
    ...(android.collapse_key === undefined ? {} : { collapseKey: android.collapse_key }),
  };
}

interface Sent {
  readonly token?: string;
  readonly fid?: string;
  readonly topic?: string;
  readonly notification: {
    readonly title: string;
    readonly body?: string;
    readonly image?: string;
  };
  readonly data?: Readonly<Record<string, string>>;
  readonly android: { readonly ttl: string; readonly collapse_key?: string };
}

describe("@relkit/fcm conformance", () => {
  test("every case of what it declares passes", async () => {
    const harness = createPushConformanceHarness({
      create: () => adapter(stub),
      behavior: fcmBehavior,
      answer: play,
      received: () => stub.requests.map(received),
      secrets: [stub.account.privateKey, "access-token-"],
      audience: { value: { topic: "news" }, to: "news" },
      // FCM has no idempotency key.
      lacks: ["idempotencyKey"],
      now: () => NOW,
    });

    const report = await runConformance(harness);

    assertConformance(report);
    const skipped = report.results.filter((result) => result.outcome === "skip");
    expect(skipped.map((result) => result.id)).toEqual([
      "user",
      "idempotency-key",
      "languages",
      "forget",
      "cancel",
      "identify",
    ]);
  });
});
