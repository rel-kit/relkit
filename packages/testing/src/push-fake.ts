/**
 * A push provider for a test (Labs, design D12): it takes the place of an entry of `providers.push`,
 * answers what the test says and records every call the application makes through that entry.
 */
import type { PushContext, PushProvider, PushResult } from "relkit/notifications/provider";
import type { TestPushAnswer, TestPushCall, TestPushFake } from "./push-fake.types.js";

export type { TestPushAnswer, TestPushCall, TestPushFake } from "./push-fake.types.js";

/**
 * Creates a push provider that accepts every call until a test says otherwise. Each push it accepts
 * gets an ID, as a provider gives one, so that `cancel` can stop it.
 * @returns The fake, for `replace: { providers: { push: { default: fake } } }`.
 * @example const push = createTestPushFake(); push.answer({ status: "gone", reason: "UNREGISTERED" });
 * @experimental Notifications are Labs and can change in any release.
 */
export function createTestPushFake(): TestPushFake {
  let calls: readonly TestPushCall[] = [];
  let answer: TestPushAnswer = { status: "accepted" };
  let accepted = 0;
  const ask = async (call: TestPushCall, { signal }: PushContext): Promise<PushResult> => {
    signal.throwIfAborted();
    calls = [...calls, call];
    const result = await (typeof answer === "function" ? answer(call) : answer);
    if (call.kind !== "send" || result.status !== "accepted" || result.id !== undefined)
      return result;

    accepted += 1;
    return { ...result, id: `push_${accepted}` };
  };
  const provider: PushProvider<unknown, unknown> = {
    send: (message, target, context) =>
      ask({ kind: "send", entry: context.entry, message, target }, context),
    sync: (change, context) => ask({ ...change, entry: context.entry }, context),
    cancel: (id, context) => ask({ kind: "cancel", entry: context.entry, id }, context),
  };

  return Object.freeze({
    ...provider,
    get calls() {
      return calls;
    },
    answer: (next: TestPushAnswer) => {
      answer = next;
    },
    clear: () => {
      calls = [];
    },
  }) as TestPushFake;
}
