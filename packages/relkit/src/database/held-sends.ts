/**
 * Publishes and job triggers that an invocation makes are held until its transaction ends: sent in
 * order after the commit, dropped on a rollback, each at most once. A held trigger gets its run id
 * at once, a UUIDv7 that RelKit makes and passes to the job service as its idempotency key. A send
 * that fails after the commit is reported with its id; nothing retries it.
 */
import type { HeldSend, HeldSendOutcome, HeldSendReport } from "./held-sends.types.js";
export type { HeldSend, HeldSendOutcome, HeldSendReport } from "./held-sends.types.js";

/**
 * A UUIDv7: 48 bits of milliseconds, then random bits, so run ids sort by creation time.
 * @returns The id in its canonical text form.
 */
export function uuidv7(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  const time = Date.now();
  for (let index = 0; index < 6; index += 1)
    bytes[index] = Math.floor(time / 2 ** (8 * (5 - index))) & 0xff;
  bytes[6] = (bytes[6]! & 0x0f) | 0x70;
  bytes[8] = (bytes[8]! & 0x3f) | 0x80;
  const hex = [...bytes].map((byte) => byte.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/**
 * The queue of one invocation's held sends.
 * @param settled - Receives the outcome of each send, for its record.
 * @returns `hold`, `take`, `flush` and `drop`.
 */
export function createHeldSends(settled?: (outcome: HeldSendOutcome) => void) {
  let queue: HeldSend[] = [];
  const record = (send: HeldSend, outcome: HeldSendOutcome["outcome"]) => {
    if (send.quiet !== true)
      settled?.({ kind: send.kind, id: send.id, target: send.target, outcome });
  };
  return Object.freeze({
    /**
     * Holds a send until the invocation ends.
     * @param send - The send and the id it reports under.
     * @returns Void; the caller already has its id.
     */
    hold: (send: HeldSend): void => {
      if (queue.at(-1)?.join?.(send) !== true) queue.push(send);
    },
    /**
     * Takes every held send without sending it, for a nested call that hands them to its caller.
     * @returns The held sends, in order.
     */
    take: (): readonly HeldSend[] => {
      const taken = queue;
      queue = [];
      return taken;
    },
    /**
     * Sends every held send in order after the commit; a failure is reported and the rest still go.
     * @param report - Receives each failure with its id.
     * @returns Completion after every send settled.
     */
    flush: async (report?: (report: HeldSendReport) => void): Promise<void> => {
      const sends = queue;
      queue = [];
      for (const send of sends) {
        try {
          await send.send();
          record(send, "sent");
        } catch (cause) {
          record(send, "failed");
          report?.({
            code: "RELKIT_DB_HELD_SEND_FAILED",
            message: `The ${send.kind} ${send.id} to ${send.target} failed after the commit; it was not retried.`,
            id: send.id,
            cause: cause instanceof Error ? cause : new Error(String(cause)),
          });
        }
      }
    },
    /**
     * Drops every held send, after a rollback.
     * @returns The dropped sends, for their records.
     */
    drop: (): readonly HeldSend[] => {
      const dropped = queue;
      queue = [];
      for (const send of dropped) {
        send.dropped?.();
        record(send, "dropped");
      }
      return dropped;
    },
  });
}
