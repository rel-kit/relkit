/** The push provider of the tests: an HTTP server the adapters of the fixture ask for each answer. */

import type { PushChange } from "../../packages/relkit/src/notifications/provider.types.ts";

/** One call, as the adapter got it. */
export interface PushCall {
  readonly message: {
    readonly id: string;
    readonly title: string;
    readonly notification: string;
    readonly url?: string;
    readonly ttlSeconds: number;
  };
  readonly target: { readonly kind: string; readonly userId?: string };
  /** The change of a group or a user, in place of a message. */
  readonly change?: PushChange;
  /** The provider's ID of the message to stop, in place of a message. */
  readonly cancelled?: string;
  readonly entry: string;
  readonly idempotencyKey: string;
  /** The server that made it. */
  readonly process: number;
}

/** What the adapter returns, or that it throws an error with the whole request in it. */
type Answer = Readonly<Record<string, unknown>> | { readonly throws: true };

/** A running stub. */
export interface PushStub {
  /** The variable that points the adapters to it. */
  readonly env: { readonly PUSH_STUB_URL: string };
  /** Every call since the start, or since the last `answerWith`. */
  readonly calls: readonly PushCall[];
  /** Answers the next calls this way and forgets the calls so far. */
  readonly answerWith: (answer: (call: PushCall) => Answer | Promise<Answer>) => void;
  readonly stop: () => void;
}

/**
 * Starts a stub that accepts every push.
 * @returns The stub.
 */
export function startPushStub(): PushStub {
  let calls: PushCall[] = [];
  let answer: (call: PushCall) => Answer | Promise<Answer> = () => ({ status: "accepted" });
  const server = Bun.serve({
    port: 0,
    hostname: "127.0.0.1",
    // A test holds a call open for as long as it needs.
    idleTimeout: 0,
    fetch: async (request) => {
      const call = (await request.json()) as PushCall;
      calls.push(call);
      return Response.json(await answer(call));
    },
  });
  return {
    env: { PUSH_STUB_URL: server.url.href },
    get calls() {
      return calls;
    },
    answerWith: (next) => {
      answer = next;
      calls = [];
    },
    stop: () => void server.stop(true),
  };
}

/**
 * Waits until something holds, and fails with what it was.
 * @param read - Reads the value.
 * @param holds - Whether it is what the test waits for.
 * @param seconds - How long to wait.
 * @returns The value.
 */
export async function eventually<Value>(
  read: () => Value | Promise<Value>,
  holds: (value: Value) => boolean,
  seconds = 15,
): Promise<Value> {
  const end = Date.now() + seconds * 1_000;
  for (;;) {
    const value = await read();
    if (holds(value)) return value;
    if (Date.now() > end) throw new Error(`It stayed ${JSON.stringify(value)?.slice(0, 2_000)}`);
    await Bun.sleep(20);
  }
}
