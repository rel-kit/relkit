/**
 * Channels whose events tell of rows (design D9, Labs), so an event must not arrive before the rows
 * are committed, nor after a rollback. Only a channel RelKit ships carries the mark: every other
 * channel sends at once, and `defineChannel` has no option for it.
 */
import { uuidv7, type HeldSend } from "../database/held-sends.js";
import { getDescriptorIdentity } from "../invocation/identity-resolve.js";
import { sharedAcrossCopies } from "../invocation/package-identity.js";
import type { RealtimeDispatcher } from "./dispatch.types.js";
import { EVENTS_TIME_LIMIT_MS, holdEvent } from "./held-events.js";
import type { TriggerReceipt } from "./types.js";

const channels = sharedAcrossCopies("held-channels@1", () => new WeakSet<object>());

/**
 * Marks a channel, whose events then wait for the commit of the invocation that sends them.
 * @param channel - The channel's descriptor.
 * @returns The same descriptor.
 */
export function markHeldChannel<Channel extends object>(channel: Channel): Channel {
  channels.add(channel);
  return channel;
}

/**
 * A dispatcher that gives the events of a marked channel to the running invocation, which sends
 * them after its commit, together, and drops them on a rollback.
 * @param dispatcher - The dispatcher that sends.
 * @param invocation - The running invocation; none outside one, where an event leaves at once,
 * under the same time limit.
 * @returns The dispatcher.
 * @example createHoldingDispatcher(dispatcher, () => undefined);
 * @experimental Notifications are Labs and can change in any release.
 */
export function createHoldingDispatcher(
  dispatcher: RealtimeDispatcher,
  invocation: () => { readonly hold: (send: HeldSend) => void } | undefined,
): RealtimeDispatcher {
  return {
    ...dispatcher,
    trigger: (request, signal) => {
      if (!channels.has(request.channel)) return dispatcher.trigger(request, signal);
      const holder = invocation();
      if (holder === undefined) {
        const limit = AbortSignal.timeout(EVENTS_TIME_LIMIT_MS);
        const until = signal === undefined ? limit : AbortSignal.any([signal, limit]);
        return dispatcher.trigger(request, until);
      }

      const eventId = uuidv7();
      holder.hold(
        holdEvent(eventId, getDescriptorIdentity(request.channel), {
          params: request.params,
          publish: async (abort) => dispatcher.trigger(request, abort),
        }),
      );
      // It has no position in the channel yet; a sender on a marked channel reads none.
      return { accepted: true, eventId, duplicate: false } as TriggerReceipt;
    },
  };
}
