/**
 * Joins the notifications worker (Labs, design D8) to a running server: it finds the mounted
 * service, its tables, its entries and their adapters, and gives the host a pass to run. An
 * application without the service gets none.
 */
import { Effect, type Context } from "effect";
import type { JsonValue } from "../contracts/index.js";
import { ExecutionSuccessLogs } from "../contracts/operation.js";
import type { SpanRuntime } from "../invocation/span-runtime.js";
import { onPushStored } from "../notifications/push-wake.js";
import type { NotificationsProps } from "../notifications/service/options.js";
import type { OutgoingPush } from "../notifications/worker/delivery.types.js";
import { runNotificationsWorker } from "../notifications/worker/notifications-worker.js";
import { DeliverySpans } from "../notifications/worker/provider-call.js";
import { builtInAmong } from "../services/import-env.js";
import { connectionsOf, tablesOf } from "./notifications-connections.js";
import type { ProviderRegistry } from "./provider-registry.js";

/** Where pushes go under `relkit dev` in place of a provider.
 * @example const outbox: PushOutbox = { store: async (push) => push.message.id };
 * @experimental Notifications are Labs and can change in any release.
 */
export interface PushOutbox {
  /** Keeps one push; `entry` is the key of the entry it would go through. */
  store(push: OutgoingPush, entry: string | undefined): Promise<string>;
}

/** What a server gives its notifications worker.
 * @example const options: Pick<NotificationsWorkerHost, "entries"> = { entries: ["default"] };
 * @experimental Notifications are Labs and can change in any release.
 */
export interface NotificationsWorkerHost {
  /** The bound descriptors of the application, which hold the mounted service. */
  readonly descriptors: Iterable<unknown>;
  /** The open databases outside every invocation, by stored ID, and the default one. */
  readonly databases: { readonly database?: unknown; readonly databases?: unknown };
  /** The started providers. */
  readonly registry: Pick<ProviderRegistry, "resolve">;
  /** The values the entries read their connections from. */
  readonly values: Readonly<Record<string, JsonValue>>;
  /** The keys of the push entries a notification uses; none for an inbox alone. */
  readonly entries: readonly string[];
  /** Keeps the pushes on this machine; no provider is asked for. */
  readonly outbox?: PushOutbox;
  /** Records a client span for each call. */
  readonly spans?: SpanRuntime;
  /** The server's logger and metrics. */
  readonly instrumentation: Context.Context<never>;
  /** Aborts when the server stops. */
  readonly signal: AbortSignal;
  /** Runs a hint once the transaction of the running invocation has committed. */
  readonly afterCommit: (hint: () => void) => void;
}

/**
 * Makes the worker of an application's notifications service.
 * @param host - What the server gives it.
 * @returns A pass that runs until the signal aborts and its calls have ended; undefined when the
 *   application has no notifications service.
 * @throws A coded error when an entry's connection cannot be resolved.
 * @example const run = createNotificationsWorker(host); await run?.();
 * @experimental Notifications are Labs and can change in any release.
 */
export function createNotificationsWorker(
  host: NotificationsWorkerHost,
): (() => Promise<void>) | undefined {
  const state = builtInAmong(host.descriptors);
  if (state === undefined) return undefined;

  const program = runNotificationsWorker({
    tables: tablesOf(state, host.databases),
    props: state.props as unknown as NotificationsProps,
    connections: connectionsOf(state.settings, host),
    stopped: aborted(host.signal),
    onWake: (wake) => onPushStored(state.settings, () => host.afterCommit(wake)),
  }).pipe(
    // It asks the database every second, and a line for each question would fill the log.
    Effect.provideService(ExecutionSuccessLogs, false),
    Effect.provideService(DeliverySpans, host.spans),
  );
  return () => Effect.runPromiseWith(host.instrumentation)(program);
}

function aborted(signal: AbortSignal): Effect.Effect<void> {
  return Effect.callback((resume) => {
    const stop = () => resume(Effect.void);
    if (signal.aborted) return stop();
    signal.addEventListener("abort", stop, { once: true });
    return Effect.sync(() => signal.removeEventListener("abort", stop));
  });
}
