/**
 * The notifications of a test application (Labs, design D12). It runs no worker: a test asks for
 * what is due at the time of its own clock, by the same program that delivers on a server. An entry
 * the test replaced gets the calls; the pushes of every other one stay in memory.
 */
import { Clock, Effect, Scope } from "effect";
import { ExecutionSuccessLogs } from "../contracts/operation.js";
import { pushEntriesOf } from "../notifications/configured-push.js";
import type { PushProvider } from "../notifications/provider.types.js";
import { shownItem, type ShownItem } from "../notifications/service/list-inbox.function.js";
import { makeConnectionWorker } from "../notifications/worker/connection-worker.js";
import { deliveryStoreLayer } from "../notifications/worker/delivery-store.service.js";
import type { PushConnection } from "../notifications/worker/delivery.types.js";
import { builtInAmong } from "../services/import-env.js";
import type { ImportState } from "../services/import-state.types.js";
import { keptConnection, providerConnection, tablesOf } from "./notifications-connections.js";
import type { NotificationsWorkerHost, PushOutbox } from "./notifications-worker.js";

/** The items `inbox` answers with. */
const INBOX_ITEMS = 100;

/** What a test application gives.
 * @example const host: Pick<NotificationsTestHost, "now"> = { now: () => 0 };
 * @experimental Notifications are Labs and can change in any release.
 */
export interface NotificationsTestHost {
  /** The bound descriptors of the application, which hold the mounted service. */
  readonly descriptors: Iterable<unknown>;
  /** The open test databases, read at the first use. */
  readonly databases: () => NotificationsWorkerHost["databases"];
  /** The replacements of push entries, by key. */
  readonly replaced: Readonly<Record<string, PushProvider<never>>>;
  /** Keeps every push that was sent. */
  readonly outbox: PushOutbox;
  /** The `appUrl` of the replaced entries that set one, by key. */
  readonly appUrls: Readonly<Record<string, string | undefined>>;
  /** The time of the test clock, in milliseconds. */
  readonly now: () => number;
}

/** What a test does with the notifications of its application.
 * @example const run = (notifications: NotificationsTestRun) => notifications.deliver();
 * @experimental Notifications are Labs and can change in any release.
 */
export interface NotificationsTestRun {
  /** Makes every call that is due, and those that take their place. */
  readonly deliver: () => Promise<void>;
  /** The newest 100 listed notifications of a user, newest first. */
  readonly inbox: (userId: string) => Promise<readonly ShownItem[]>;
}

/**
 * Joins a test to the notifications service of its application. The workers live in the caller's
 * scope, so an entry that refused its connection rests between two deliveries as on a server.
 * @param host - What the test application gives.
 * @returns The two operations; undefined when the application has no notifications service.
 * @example const run = yield* makeNotificationsTestRun(host);
 * @experimental Notifications are Labs and can change in any release.
 */
export const makeNotificationsTestRun = Effect.fn("NotificationsTest.make")(function* (
  host: NotificationsTestHost,
) {
  const state = builtInAmong(host.descriptors);
  if (state === undefined) return undefined;

  const scope = yield* Effect.scope;
  const context = yield* Effect.context<never>();
  const clock = testClock(yield* Clock.Clock, host.now);
  const tables = yield* Effect.cached(Effect.sync(() => tablesOf(state, host.databases())));
  const workers = yield* Effect.cached(
    Effect.gen(function* () {
      const store = deliveryStoreLayer(yield* tables);
      return yield* Effect.forEach(connectionsFor(state, host), (connection) =>
        // One call at a time: two about the same member would put one back for a second.
        makeConnectionWorker(connection, { maxCalls: 1 }).pipe(Effect.provide(store)),
      );
    }).pipe(Effect.provideService(Scope.Scope, scope)),
  );
  const run = <Value>(effect: Effect.Effect<Value, unknown>) =>
    Effect.runPromiseWith(context)(
      effect.pipe(
        Effect.provideService(Clock.Clock, clock),
        Effect.provideService(ExecutionSuccessLogs, false),
      ),
    );

  return Object.freeze<NotificationsTestRun>({
    deliver: () =>
      run(
        Effect.flatMap(workers, (started) =>
          Effect.forEach(started, ({ drain }) => drain, { discard: true }),
        ),
      ),
    inbox: (userId) =>
      run(
        Effect.flatMap(tables, ({ items }) =>
          Effect.promise(() =>
            items.findMany({
              where: { userId, inbox: true, archivedAt: null },
              orderBy: { createdAt: "desc", id: "desc" },
              limit: INBOX_ITEMS,
            }),
          ),
        ),
      ).then((rows) => rows.map(shownItem)),
  });
});

function connectionsFor(
  { settings }: ImportState,
  { replaced, outbox, appUrls }: NotificationsTestHost,
): readonly PushConnection[] {
  return pushEntriesOf(settings).map((entry) => {
    const provider = replaced[entry.key];
    if (provider === undefined) return keptConnection(entry.key, entry, outbox);

    const connection = providerConnection(entry, provider, appUrls[entry.key]);
    return {
      ...connection,
      deliver: async (push, context) => {
        const result = await connection.deliver(push, context);
        if (result.status === "accepted") await outbox.store(push, entry.key);
        return result;
      },
    };
  });
}

/** Tells the time of the test, and waits in real time: a time limit still ends a call. */
function testClock(live: Clock.Clock, now: () => number): Clock.Clock {
  const nanos = () => BigInt(Math.trunc(now())) * 1_000_000n;
  return {
    currentTimeMillisUnsafe: now,
    currentTimeMillis: Effect.sync(now),
    currentTimeNanosUnsafe: nanos,
    currentTimeNanos: Effect.sync(nanos),
    monotonicTimeNanosUnsafe: () => live.monotonicTimeNanosUnsafe(),
    monotonicTimeNanos: live.monotonicTimeNanos,
    sleep: (duration) => live.sleep(duration),
  };
}
