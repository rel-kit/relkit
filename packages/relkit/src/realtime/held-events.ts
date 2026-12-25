/**
 * The events a marked channel holds until a commit (design D9, Labs). A notification may go to 500
 * users, whose response waits for these events, so all that an invocation sends in a row is one held
 * send: it publishes some events at a time under one time limit, and what is left then is
 * interrupted. The rows are stored, so a user who misses an event finds them on the next read.
 */
import { Data, Effect, Ref } from "effect";
import type { HeldSend } from "../database/held-sends.types.js";
import { canonicalJson } from "../contracts/index.js";

/** How many users' events are on their way at once. */
const CONCURRENCY = 32;

/** How long, in milliseconds, a response waits for the events of its committed rows. */
export const EVENTS_TIME_LIMIT_MS = 3_000;

/** One event of a marked channel. */
export interface HeldEvent {
  /** Its channel's `params`, which name the user: events of the same ones keep their order. */
  readonly params: unknown;
  /** Publishes it, until the signal aborts. */
  readonly publish: (signal: AbortSignal) => Promise<unknown>;
}

/**
 * Events that were not published: refused, or left when the time was up. It holds counts alone, for
 * what a provider throws may quote the event.
 */
class HeldEventsError extends Data.TaggedError("Realtime.HeldEventsError")<{
  /** How many were not. */
  readonly unsent: number;
  /** How many there were. */
  readonly total: number;
}> {
  override get message(): string {
    return `${this.unsent} of ${this.total} events were not sent`;
  }
}

const batches = new WeakMap<HeldSend, HeldEvent[]>();

/**
 * Holds an event. The next one of the same channel joins it, unless something else is held between.
 * @param id - The event's ID, which the records of all that join carry.
 * @param target - The channel's stored ID.
 * @param event - The event.
 * @returns The held send.
 */
export function holdEvent(id: string, target: string, event: HeldEvent): HeldSend {
  const events = [event];
  const held: HeldSend = {
    kind: "publish",
    id,
    target,
    join: (next) => {
      const joining = next.target === target ? batches.get(next) : undefined;
      if (joining === undefined) return false;
      events.push(...joining);
      return true;
    },
    send: () => Effect.runPromise(publishEvents(events)),
  };
  batches.set(held, events);
  return held;
}

/** Publishes events, each user's in order, and fails when any was not sent in time. */
const publishEvents = Effect.fn("Realtime.publishHeldEvents")(function* (
  events: readonly HeldEvent[],
) {
  const sent = yield* Ref.make(0);
  const publish = (event: HeldEvent) =>
    Effect.tryPromise((signal) => event.publish(signal)).pipe(
      Effect.andThen(Ref.update(sent, (count) => count + 1)),
      // Counted below: one that fails stops no other.
      Effect.ignore,
    );
  yield* Effect.forEach(
    byUser(events),
    (own) => Effect.forEach(own, (event) => publish(event), { discard: true }),
    { concurrency: CONCURRENCY, discard: true },
  ).pipe(Effect.timeoutOption(EVENTS_TIME_LIMIT_MS));

  const unsent = events.length - (yield* Ref.get(sent));
  if (unsent > 0) return yield* new HeldEventsError({ unsent, total: events.length });
});

/** The events in groups with the same params, which are published one after the other. */
function byUser(events: readonly HeldEvent[]): Iterable<readonly HeldEvent[]> {
  const groups = new Map<string, HeldEvent[]>();
  for (const event of events) {
    const key = canonicalJson(event.params as never);
    const group = groups.get(key);
    if (group === undefined) groups.set(key, [event]);
    else group.push(event);
  }
  return groups.values();
}
