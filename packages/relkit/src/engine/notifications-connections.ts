/**
 * What the notifications worker works on, from what its host gives (Labs, design D8 and D12): the
 * service's tables, and one connection for each push entry, through its adapter or into an outbox.
 */
import { LOCAL_OUTBOX, pushEntriesOf } from "../notifications/configured-push.js";
import type { ConfiguredPushEntry } from "../notifications/configured-push.js";
import type { PushProvider, PushResult } from "../notifications/provider.types.js";
import type { ServiceTables } from "../notifications/service/context.js";
import type { PushConnection } from "../notifications/worker/delivery.types.js";
import { boundDatabaseOf } from "../services/import-bindings.js";
import { databaseView } from "../services/import-context.js";
import { boundEntitiesOf } from "../services/import-entities.js";
import type { ImportState } from "../services/import-state.types.js";
import type { NotificationsWorkerHost, PushOutbox } from "./notifications-worker.js";
import { resolveProviderBindingConfiguration } from "./provider-binding-resolution.js";

/**
 * The service's tables in the database it is bound to, where each write commits on its own.
 * @param state - The mounted service.
 * @param databases - The open databases of the host.
 * @returns The repositories.
 */
export function tablesOf(
  state: ImportState,
  databases: NotificationsWorkerHost["databases"],
): ServiceTables {
  const member = [...(state.made?.members.values() ?? [])].find(
    ({ packageName }) => packageName === "notifications.accept",
  );
  const { dependencies = {} } = (member?.descriptor ?? {}) as { readonly dependencies?: object };
  const database = boundDatabaseOf(databases, {
    id: member?.name ?? state.packageName,
    dependencies,
  });
  return databaseView(database, boundEntitiesOf(state)) as ServiceTables;
}

/**
 * The connections of a server's worker.
 * @param settings - What the mounting call keeps for the service.
 * @param host - The entries a notification uses, and the outbox in their place, if any.
 * @returns One connection for each entry, and with an outbox one for pushes without an entry.
 */
export function connectionsOf(
  settings: object | undefined,
  { entries, outbox, registry, values }: NotificationsWorkerHost,
): readonly PushConnection[] {
  const configured = pushEntriesOf(settings).filter(({ key }) => entries.includes(key));
  if (outbox !== undefined)
    return [
      ...configured.map((entry) => keptConnection(entry.key, entry, outbox)),
      keptConnection(LOCAL_OUTBOX, undefined, outbox),
    ];

  return configured.map((entry) => {
    const { binding, value } = registry.resolve("push", entry.key);
    const { appUrl } = resolveProviderBindingConfiguration(binding, { values }).connection;
    return providerConnection(
      entry,
      value as PushProvider<never>,
      typeof appUrl === "string" ? appUrl : undefined,
    );
  });
}

/**
 * A connection whose pushes stay in this process or on this machine.
 * @param key - The name its deliveries are stored under.
 * @param entry - The entry in whose place it stands, if any.
 * @param outbox - Keeps the pushes.
 * @returns The connection; its other calls end as skipped.
 */
export function keptConnection(
  key: string,
  entry: ConfiguredPushEntry | undefined,
  outbox: PushOutbox,
): PushConnection {
  return {
    key,
    entry,
    appUrl: undefined,
    outbox: true,
    deliver: async (push) => ({ status: "accepted", id: await outbox.store(push, entry?.key) }),
    sync: undeclared,
    cancel: undeclared,
  };
}

/**
 * A connection through the adapter of an entry.
 * @param entry - The entry.
 * @param provider - What its adapter started.
 * @param appUrl - The address a relative link is opened under.
 * @returns The connection.
 */
export function providerConnection(
  entry: ConfiguredPushEntry,
  provider: PushProvider<never>,
  appUrl: string | undefined,
): PushConnection {
  return {
    key: entry.key,
    entry,
    appUrl,
    outbox: false,
    deliver: async ({ message, target }, context) => {
      if (target === undefined)
        return { status: "refused", scope: "message", reason: "No device." };
      return provider.send(message as never, target as never, context);
    },
    sync: async (change, context) => provider.sync?.(change, context) ?? undeclared(),
    cancel: async (id, context) => provider.cancel?.(id, context) ?? undeclared(),
  };
}

/** The answer for a call the entry's adapter has no method for. */
const undeclared = async (): Promise<PushResult> => ({
  status: "refused",
  scope: "message",
  reason: "The adapter declares this call and has no method for it.",
});
