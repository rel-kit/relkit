/**
 * The push suite passes a correct adapter for devices and one for users, passes an adapter that has
 * `send` alone, and fails one broken adapter for each case, in that case and in no other.
 */
import type { PushContext, PushResult } from "relkit/notifications/provider";
import { describe, expect, test } from "vitest";
import { assertConformance, runConformance } from "../../src/conformance.js";
import {
  createPushConformanceHarness,
  PUSH_CONFORMANCE_CASES,
  type PushConformanceOptions,
} from "../../src/push-conformance.js";
import { BROKEN } from "./broken-adapters.js";
import { DEVICES, KEY, memoryPush, SEND_ALONE, USERS, withResult } from "./memory-push.js";

const run = (options: PushConformanceOptions) =>
  runConformance(createPushConformanceHarness(options));

async function skipped(options: PushConformanceOptions): Promise<readonly string[]> {
  const report = await run(options);
  assertConformance(report);
  return report.results.filter((result) => result.outcome === "skip").map((result) => result.id);
}

test("a correct adapter for devices passes and skips only what it does not declare", async () => {
  expect(await skipped(memoryPush(DEVICES))).toEqual(["user", "languages"]);
});

test("a correct adapter for users passes and skips only the kinds of address", async () => {
  expect(await skipped(memoryPush(USERS))).toEqual(["device-token", "device-fid"]);
});

test("an adapter with send alone passes and skips every optional operation", async () => {
  expect(await skipped(memoryPush(SEND_ALONE))).toEqual([
    "device-fid",
    "user",
    "audience",
    "group-audience",
    "languages",
    "join",
    "leave",
    "group-names",
    "repeated-change",
    "forget",
    "cancel",
    "identify",
  ]);
});

describe("a broken adapter fails its case and no other", () => {
  for (const { id } of PUSH_CONFORMANCE_CASES)
    test(id, async () => {
      const { behavior, fault, says } = BROKEN[id];

      const report = await run(memoryPush(behavior, fault));

      const failed = report.results.filter((result) => result.outcome === "fail");
      expect(failed.map((result) => result.id)).toEqual([id]);
      expect(failed[0]?.error).toContain(says);
      expect(failed[0]?.error).toContain("The contract asks");
    });
});

test("an adapter that drops the language of the message's own text fails", async () => {
  const options = memoryPush(USERS, (adapter) => ({
    ...adapter,
    send: ({ locale: _dropped, ...message }, target, context) =>
      adapter.send(message, target, context),
  }));

  await expect(createPushConformanceHarness(options).run("languages")).rejects.toThrow(
    "lost the text in ar",
  );
});

describe("an adapter that looks at the signal and never gives it to its request fails", () => {
  const deaf = (context: PushContext): PushContext => {
    context.signal.throwIfAborted();
    return { ...context, signal: new AbortController().signal };
  };

  test("in send", async () => {
    const options = memoryPush(SEND_ALONE, (adapter) => ({
      ...adapter,
      send: async (message, target, context) => adapter.send(message, target, deaf(context)),
    }));

    await expect(createPushConformanceHarness(options).run("abort")).rejects.toThrow(
      "send still waited for the provider after its signal was aborted",
    );
  });

  test("in cancel", async () => {
    const options = memoryPush(USERS, (adapter) => ({
      ...adapter,
      cancel: async (id, context) => adapter.cancel(id, deaf(context)),
    }));

    await expect(createPushConformanceHarness(options).run("abort")).rejects.toThrow(
      "cancel still waited for the provider after its signal was aborted",
    );
  });
});

describe("an adapter that answers once its request is aborted", () => {
  const answering = (result: PushResult) =>
    memoryPush(SEND_ALONE, (adapter) => ({
      ...adapter,
      send: async (message, target, context) => {
        context.signal.throwIfAborted();
        return adapter.send(message, target, context).catch(() => result);
      },
    }));

  test("passes with retry, which RelKit makes again as it does a rejection", async () => {
    const options = answering({ status: "retry", reason: "no answer" });
    await createPushConformanceHarness(options).run("abort");
  });

  test.each<PushResult>([
    { status: "accepted" },
    { status: "gone", reason: "no answer" },
    { status: "refused", scope: "message", reason: "no answer" },
  ])("fails with $status, which ends the delivery", async (result) => {
    await expect(createPushConformanceHarness(answering(result)).run("abort")).rejects.toThrow(
      "send gave an outcome for a request that was aborted",
    );
  });
});

test.each(["", "  "])("the secret %j is refused, since every text holds it", (secret) => {
  expect(() =>
    createPushConformanceHarness({ ...memoryPush(SEND_ALONE), secrets: [KEY, secret] }),
  ).toThrow("secrets has an empty value");
});

test("a key in a log fails, and the console is put back", async () => {
  const log = console.log;
  const options = memoryPush(SEND_ALONE, (adapter) => ({
    ...adapter,
    send: (message, target, context) => {
      console.log("Sending with", { key: KEY });
      return adapter.send(message, target, context);
    },
  }));

  const harness = createPushConformanceHarness(options);

  await expect(harness.run("private-values")).rejects.toThrow("a key of the adapter in a log");
  expect(console.log).toBe(log);
});

test("a key in the cause of an error fails", async () => {
  const options = memoryPush(SEND_ALONE, (adapter) => ({
    ...adapter,
    send: async (message, target, context) => {
      try {
        return await adapter.send(message, target, context);
      } catch (cause) {
        throw new Error("The call failed", { cause: new Error(`${KEY} got no answer`, { cause }) });
      }
    },
  }));

  const harness = createPushConformanceHarness(options);

  await expect(harness.run("private-values")).rejects.toThrow("a key of the adapter in an error");
});

test("what the provider has no place for is not asked", async () => {
  const options = memoryPush(SEND_ALONE, (adapter) =>
    withResult(
      {
        ...adapter,
        send: ({ url: _url, collapseKey: _key, ...message }, target, context) =>
          adapter.send(message, target, { ...context, idempotencyKey: "" }),
      },
      (result) => (result.status === "retry" ? { status: "retry", reason: "busy" } : result),
    ),
  );

  expect(
    await skipped({
      ...options,
      lacks: ["gone", "retryAfter", "idempotencyKey", "url", "collapseKey"],
    }),
  ).toEqual(expect.arrayContaining(["gone", "idempotency-key"]));
});
