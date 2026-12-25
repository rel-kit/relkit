/**
 * The notifications worker on an in-memory SQLite database, with an adapter that answers what a test
 * tells it, on the test clock.
 */
import { Effect, Logger, Queue, References } from "effect";
import { TestClock } from "effect/testing";
import { defineNotification } from "../../src/app/notifications.js";
import { activateDatabaseService } from "../../src/database/activate-database.js";
import { ExecutionSuccessLogs } from "../../src/contracts/operation.js";
import { uuidv7 } from "../../src/database/held-sends.js";
import { defineDatabase } from "../../src/database/index.js";
import { bindDescriptorIdentity } from "../../src/invocation/identity-bind.js";
import type { ConfiguredPushEntry } from "../../src/notifications/configured-push.js";
import type { PushContext, PushResult } from "../../src/notifications/provider.types.js";
import type { ServiceTables } from "../../src/notifications/service/context.js";
import { notificationEntities } from "../../src/notifications/service/entities.js";
import type { NotificationsProps } from "../../src/notifications/service/options.js";
import { makeConnectionWorker } from "../../src/notifications/worker/connection-worker.js";
import { deliveryStoreLayer } from "../../src/notifications/worker/delivery-store.service.js";
import type {
  DeliveryRow,
  OutgoingPush,
  PushConnection,
} from "../../src/notifications/worker/delivery.types.js";
import { s } from "../../src/schema/index.js";

export const NOW = Date.parse("2026-12-24T12:00:00.000Z");
export const SECOND = 1_000;
export const MINUTE = 60 * SECOND;
export const DAY = 24 * 60 * MINUTE;

export const PROPS: NotificationsProps = {
  inbox: { live: false, retention: "90 days" },
  devices: { staleAfter: "270 days" },
  defaultLocale: "en",
  locales: ["en"],
};

/** Words that only a user, a device or a text holds. */
export const PRIVATE = {
  user: "user-of-the-parcel",
  token: "token-of-the-browser",
  title: "title-your-parcel",
  body: "body-behind-the-door",
};

export const BEACON: ConfiguredPushEntry = {
  key: "default",
  adapter: "beacon",
  behavior: { targets: "device", addresses: ["token"], groups: true, cancel: true },
};
export const HERALD: ConfiguredPushEntry = {
  key: "users",
  adapter: "herald",
  behavior: { targets: "user", groups: true, forget: true, cancel: true },
};

/** Defines and binds a notification of the application under test. */
const notification = (name: string, push: object, preference?: "required" | "optIn") =>
  bindDescriptorIdentity(
    defineNotification({
      input: s.object({}),
      content: () => ({ title: "Text" }),
      channels: { push: push as never },
      ...(preference === undefined ? {} : { preference }),
    } as never) as object,
    `orders.${name}`,
  );
notification("plain", {});
notification("unlessSeen", { unless: "seen" });
notification("unlessRead", { unless: "read" });
notification("required", {}, "required");
notification("optIn", {}, "optIn");

/** A call the adapter got. */
export interface Call {
  readonly push: OutgoingPush;
  readonly context: PushContext;
}

/** The dialect of the runtime the suite runs on: CI runs it on Node and on Bun. */
const openDialect = async (path: string): Promise<object> => {
  const { sqliteDialect } =
    process.versions["bun"] === undefined
      ? await import("../../src/runtime/node/sqlite-dialect.js")
      : await import("../../src/runtime/bun/sqlite-dialect.js");
  return sqliteDialect(path);
};

/** Opens the tables of the service; the scope of the test closes them. */
export const openTables = Effect.acquireRelease(
  Effect.promise(async () => {
    const active = await activateDatabaseService(
      defineDatabase({ entities: notificationEntities }),
      {
        connection: { entry: "default", adapterId: "sqlite", path: ":memory:" },
        sqliteDialect: openDialect,
      },
    );
    await active.createSchema();
    return active;
  }),
  (active) => Effect.promise(() => active.close()),
).pipe(
  Effect.map(({ context }) => context as ServiceTables),
  Effect.tap(() => TestClock.setTime(NOW)),
);

/** Writes a device of a user. */
export const addDevice = (tables: ServiceTables, given: object = {}) =>
  Effect.promise(() =>
    tables.devices.insert({
      data: {
        id: uuidv7(),
        installationId: uuidv7(),
        userId: PRIVATE.user,
        adapter: "beacon",
        platform: "web",
        addressKind: "token",
        address: PRIVATE.token,
        addressHash: uuidv7(),
        locale: null,
        createdAt: new Date(NOW),
        lastSeenAt: new Date(NOW),
        ...given,
      },
    }),
  );

/** Writes a row of the inbox. */
export const addItem = (tables: ServiceTables, given: object = {}) =>
  Effect.promise(() =>
    tables.items.insert({
      data: {
        id: uuidv7(),
        userId: PRIVATE.user,
        notification: "orders.plain",
        title: PRIVATE.title,
        inbox: true,
        createdAt: new Date(NOW),
        ...given,
      },
    }),
  );

/** The message a send stores. */
export const messageOf = (name = "plain", given: object = {}) => ({
  title: PRIVATE.title,
  body: PRIVATE.body,
  data: {},
  notification: `orders.${name}`,
  urgency: "active" as const,
  ...given,
});

let written = 0;
/** An ID above every one before it: two of `uuidv7` within a millisecond sort by chance. */
const nextId = () => `01900000-0000-7000-8000-${String(++written).padStart(12, "0")}`;

/** Writes a waiting push that is due now and worth a day. */
export const addDelivery = (tables: ServiceTables, given: Partial<DeliveryRow> = {}) =>
  Effect.promise(() =>
    tables.deliveries.insert({
      data: {
        id: nextId(),
        kind: "push",
        itemId: null,
        userId: PRIVATE.user,
        deviceId: null,
        connection: "default",
        state: "pending",
        nextAt: new Date(NOW),
        expiresAt: new Date(NOW + DAY),
        createdAt: new Date(NOW),
        message: messageOf(),
        ...given,
      },
    }),
  );

/** A delivery as the table holds it. */
export const deliveryOf = (tables: ServiceTables, { id }: { readonly id: string }) =>
  Effect.promise(() => tables.deliveries.findOneOrFail({ where: { id } }));

/** Puts a user in a group. */
export const addMembership = (tables: ServiceTables, group: string, userId = PRIVATE.user) =>
  Effect.promise(() =>
    tables.memberships.insert({ data: { userId, group, createdAt: new Date(NOW) } }),
  );

/** A connection whose adapter answers with `answer`, and the calls it got. */
export const fakeConnection = Effect.fn("fakeConnection")(function* (
  answer: (call: Call) => PushResult | Promise<PushResult> = () => ({ status: "accepted" }),
  given: Partial<PushConnection> = {},
) {
  const calls = yield* Queue.unbounded<Call>();
  const made: Call[] = [];
  const connection: PushConnection = {
    key: "default",
    entry: BEACON,
    appUrl: "https://shop.example",
    outbox: false,
    deliver: async (push, context) => {
      const call = { push, context };
      made.push(call);
      Queue.offerUnsafe(calls, call);
      return answer(call);
    },
    sync: () => Promise.reject(new Error("No change was expected.")),
    cancel: () => Promise.reject(new Error("No cancellation was expected.")),
    ...given,
  };
  return { connection, calls, made };
});

/** The worker of a connection on the tables. */
export const workerOf = (tables: ServiceTables, connection: PushConnection) =>
  makeConnectionWorker(connection).pipe(
    Effect.provide(deliveryStoreLayer(tables)),
    Effect.map((worker) => ({
      ...worker,
      run: quiet(worker.run),
      drain: quiet(worker.drain),
    })),
  );

/** Lets the worker go on in real time, for statements and promises; the test clock stands still. */
export const settle = Effect.promise(() => new Promise<void>((resolve) => setTimeout(resolve, 5)));

/** Waits until a condition on the tables holds. */
export const until = (condition: Effect.Effect<boolean>) =>
  settle.pipe(Effect.andThen(condition), Effect.repeat({ while: (held) => !held }), Effect.asVoid);

/** Moves the clock step by step, each time after the worker has gone to rest, until `event`. */
export const clockUntil = <A>(event: Effect.Effect<A>, step = SECOND) =>
  Effect.raceFirst(event, settle.pipe(Effect.andThen(TestClock.adjust(step)), Effect.forever));

/** The worker logs no statement that succeeds, as its host runs it. */
export const quiet = Effect.provideService(ExecutionSuccessLogs, false);

/** What the worker logged while an effect ran, one text for each line with its fields. */
export const withLog = <A, E, R>(use: (lines: readonly string[]) => Effect.Effect<A, E, R>) => {
  const lines: string[] = [];
  const logger = Logger.make((event) => {
    const fields = event.fiber.getRef(References.CurrentLogAnnotations);
    lines.push(JSON.stringify([event.logLevel, event.message, fields]));
  });
  return use(lines).pipe(Effect.provide(Logger.layer([logger])));
};
