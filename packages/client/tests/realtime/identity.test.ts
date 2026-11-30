import { expect, it } from "vitest";
import { RealtimeManager } from "../../src/react/realtime-manager.js";
import type { RealtimeFrame } from "../../src/react/realtime-manager.types.js";
import { checkpoint } from "./session-fixture.js";

/**
 * `RelkitProvider` replaces its `RealtimeManager` when the identity or the session changes and
 * disposes the old one. A frame the transport delivers after that, even from a source that ignores
 * the abort, must not reach the previous identity's listener.
 */
it("an identity change aborts the subscription and ignores frames sent for the previous one", async () => {
  const opened = Promise.withResolvers<void>();
  const late = Promise.withResolvers<IteratorResult<RealtimeFrame>>();
  const requests: unknown[] = [];
  let signal: AbortSignal | undefined;
  let pulls = 0;
  const client = {
    "relkit.realtime.subscribe": async (input: unknown, call: { signal: AbortSignal }) => {
      requests.push(input);
      signal = call.signal;
      opened.resolve();
      return {
        [Symbol.asyncIterator]: () => ({
          // The first pull answers at once, the second ignores the signal and answers late, and
          // the stream then ends.
          next: async (): Promise<IteratorResult<RealtimeFrame>> => {
            const pull = pulls++;
            if (pull === 0)
              return { done: false, value: { kind: "caught-up", checkpoint: checkpoint("1") } };
            if (pull === 1) return await late.promise;
            return { done: true, value: undefined };
          },
          return: async () => ({ done: true as const, value: undefined }),
        }),
      };
    },
  };
  const before = new RealtimeManager(client, { identityScope: "user:a", sessionEpoch: "one" });
  const received: RealtimeFrame[] = [];
  before.subscribe("declared", { room: 1 }, (frame) => received.push(frame));
  await opened.promise;
  await expect.poll(() => received.length).toBe(1);
  expect(requests[0]).toMatchObject({
    expectedIdentity: { identityScope: "user:a", sessionEpoch: "one" },
  });

  before.dispose();
  expect(signal?.aborted).toBe(true);
  late.resolve({
    done: false,
    value: { kind: "event", checkpoint: checkpoint("2"), event: "updated", payload: {} },
  });
  await before.close();

  expect(received).toEqual([{ kind: "caught-up", checkpoint: checkpoint("1") }]);
  expect(before.status).toBe("idle");
  expect(() => before.subscribe("declared", { room: 1 }, () => undefined)).toThrow(
    "Realtime manager is disposed.",
  );
});
