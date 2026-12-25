/**
 * The worker of the notifications service (Labs, design D8 and D10): one program for the life of a
 * server. It delivers the pushes of each entry beside the others, removes old rows every hour, and
 * at the stop claims nothing more and waits for the calls that run. How long it may wait is the
 * server's drain timeout, not its own.
 */
import { Effect, Fiber } from "effect";
import type { ServiceTables } from "../service/context.js";
import type { NotificationsProps } from "../service/options.js";
import { makeConnectionWorker } from "./connection-worker.js";
import { deliveryStoreLayer } from "./delivery-store.service.js";
import type { PushConnection } from "./delivery.types.js";
import { pruneHourly } from "./prune.js";

/** What the worker of one application works on. */
export interface NotificationsWorkerOptions {
  /** The tables of the service, where each write commits on its own. */
  readonly tables: ServiceTables;
  /** The options of the mount. */
  readonly props: NotificationsProps;
  /** The entries it sends through; none in an application that only has an inbox. */
  readonly connections: readonly PushConnection[];
  /** Ends when the server stops. */
  readonly stopped: Effect.Effect<void>;
  /** Takes the function that makes the worker look for due pushes at once. */
  readonly onWake: (wake: () => void) => void;
}

/**
 * Runs the worker until the server stops.
 * @param options - The tables, the entries and the stop.
 * @returns Nothing, once every call that ran at the stop has ended.
 */
export const runNotificationsWorker = Effect.fn("NotificationsWorker.run")(function* ({
  tables,
  props,
  connections,
  stopped,
  onWake,
}: NotificationsWorkerOptions) {
  const program = Effect.gen(function* () {
    const workers = yield* Effect.forEach(connections, (connection) =>
      makeConnectionWorker(connection),
    );
    onWake(() => workers.forEach(({ wake }) => wake()));
    const keepGroups = connections.flatMap(({ entry }) =>
      entry?.behavior.groups === true ? [entry] : [],
    );
    const loops = yield* Effect.forEach(
      [...workers.map(({ run }) => run), pruneHourly(tables, props, keepGroups)],
      (loop) => Effect.forkScoped(loop),
    );
    // A loop ends only by a fault of its own, which then ends the worker, and the host starts it again.
    yield* Effect.raceFirst(stopped, Effect.asVoid(Fiber.joinAll(loops))).pipe(
      Effect.ensuring(Fiber.interruptAll(loops)),
      Effect.ensuring(Effect.forEach(workers, ({ settled }) => settled, { discard: true })),
    );
  });
  yield* program.pipe(Effect.scoped, Effect.provide(deliveryStoreLayer(tables)));
});
