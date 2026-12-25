/** The push conformance suite of `@relkit/testing` over `@relkit/onesignal` and a stub of its API. */
import { assertConformance, runConformance } from "@relkit/testing/conformance";
import {
  createPushConformanceHarness,
  type PushProviderAnswer,
  type ReceivedPushCall,
} from "@relkit/testing/push-conformance";
import { afterAll, beforeAll, expect, test } from "vitest";
import { oneSignalBehavior } from "../src/index.js";
import { adapter } from "./fixture.js";
import {
  messageId,
  NOW,
  startOneSignalStub,
  type OneSignalCall,
  type OneSignalStub,
  type StubAnswer,
} from "./onesignal-stub.js";

let stub: OneSignalStub;
beforeAll(async () => {
  stub = await startOneSignalStub();
});
afterAll(() => stub.stop());

/** Every refusal repeats the request, the worst case for what an adapter passes on. */
function play(answer: PushProviderAnswer): void {
  stub.drop(answer.kind === "unreachable");
  if (answer.kind === "accepted" || answer.kind === "unreachable") return stub.answer();
  if (answer.kind === "silent") return stub.answer(() => new Promise(() => {}));
  stub.answer((call) => refusal(answer, JSON.stringify(call)));
}

function refusal(answer: PushProviderAnswer, text: string): StubAnswer {
  switch (answer.kind) {
    case "gone":
      return { status: 200, body: { id: "", errors: [text] } };
    case "busy":
      return {
        status: 429,
        body: { errors: [text] },
        headers: { "retry-after": String(answer.retryAfterMs / 1_000) },
      };
    case "connectionRefused":
      return { status: 401, body: { errors: [text] } };
    default:
      return { status: 400, body: { errors: [text] } };
  }
}

/** Reads a request to OneSignal back into what the suite compares. */
function received({ method, path, body }: OneSignalCall, index: number): ReceivedPushCall {
  const userId = /\/users\/by\/external_id\/(.+)$/u.exec(path)?.[1];
  if (userId !== undefined && method === "DELETE")
    return { kind: "forget", userId: decodeURIComponent(userId) };
  if (path.includes("/users")) {
    const { identity, properties } = body as never as Changed;
    const [[group, value] = ["", ""]] = Object.entries(properties.tags);
    const member = userId === undefined ? identity!.external_id : decodeURIComponent(userId);
    return { kind: value === "" ? "leave" : "join", group, member };
  }
  if (method === "DELETE") return { kind: "cancel", id: path.split("/").at(-1) ?? "" };

  const sent = body as never as Sent;
  const { headings, contents } = sent;
  const text = (language: string) =>
    headings === undefined
      ? { title: contents[language]! }
      : { title: headings[language]!, body: contents[language]! };
  return {
    kind: "send",
    to: sent.include_aliases?.external_id[0] ?? sent.filters?.[0]?.key ?? "",
    id: messageId(index + 1),
    ...text("en"),
    data: sent.data ?? {},
    ttlSeconds: sent.ttl,
    idempotencyKey: sent.idempotency_key,
    localized: Object.fromEntries(
      Object.keys(contents).map((language) => [language, text(language)]),
    ),
    ...(sent.url === undefined ? {} : { url: sent.url }),
    ...(sent.big_picture === undefined ? {} : { imageUrl: sent.big_picture }),
    ...(sent.collapse_id === undefined ? {} : { collapseKey: sent.collapse_id }),
  };
}

interface Changed {
  readonly identity?: { readonly external_id: string };
  readonly properties: { readonly tags: Readonly<Record<string, string>> };
}

interface Sent {
  readonly include_aliases?: { readonly external_id: readonly string[] };
  readonly filters?: readonly { readonly key: string }[];
  readonly contents: Readonly<Record<string, string>>;
  readonly headings?: Readonly<Record<string, string>>;
  readonly data?: Readonly<Record<string, string>>;
  readonly url?: string;
  readonly big_picture?: string;
  readonly collapse_id?: string;
  readonly ttl: number;
  readonly idempotency_key: string;
}

test.each(["with identity off", "with identity checked"])("every case passes %s", async (name) => {
  stub.checkIdentity(name === "with identity checked");
  const { identityKey, apiKey } = stub.account;
  const harness = createPushConformanceHarness({
    create: () => adapter(stub, { identityKey }),
    behavior: oneSignalBehavior,
    answer: play,
    received: () => stub.calls.map(received),
    secrets: [apiKey, identityKey, identityKey.split("\n")[1]!],
    audience: {
      value: { filters: [{ field: "tag", key: "level", relation: ">", value: "3" }] },
      to: "level",
    },
    now: () => NOW,
  });

  const report = await runConformance(harness);

  assertConformance(report);
  const skipped = report.results.filter((result) => result.outcome === "skip");
  // OneSignal holds the devices.
  expect(skipped.map((result) => result.id)).toEqual(["device-token", "device-fid"]);
});
